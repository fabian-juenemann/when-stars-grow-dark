// Act 2B: Earth, Moon & ESA Gaia spacecraft at Sun-Earth L2 (Salt 2.0).
// Sweeps from Earth's sunlit Atlantic/European terminator past the cratered Moon,
// along the L2 transfer axis to a hero orbit around the spinning ESA Gaia
// spacecraft with its two lines of sight, 106.5 degrees apart. The spacecraft
// itself is drawn in code by gaia-craft.js, in a frame with +Y along the spin
// axis, -Y towards the Sun and +Z in the middle between the lines of sight.
import * as T from 'three';
import { Globe, MoonMaterial } from '/saltkit/engine/globe.js';
import { ScaleTrack } from '/saltkit/engine/scale-track.js';
import { clamp, lerp, smooth } from '/saltkit/engine/math.js';
import { steadyLine } from '/saltkit/engine/steady-marks.js';
import { DEG2RAD, PALETTE } from './config.js';
import { cloudsOfEarth, EARTH_CLOUDS, EARTH_WIND } from './earth-clouds.js';
import { buildEuropeOverlay } from './esa-tribute.js';
import { FROM, OWN, drawn } from './proof-sources.js';
import { IMAGE_LIMIT } from './evidence-class.js';
import { buildGaiaCraft, createSightLines } from './gaia-craft.js';
import { applyCanonicalSun, getGlobalStarFilter, makeStarAsset, SHINE } from './star-assets.js';
import { SUN_ON_THE_WAY } from './story-film.js';
import { proveSun } from './sun-corona.js';
import { ARRIVAL_LIMIT, askForArrival, either, optionalAsset, plainMap, twice, within } from './optional-asset.js';
import { GAIA_EXIT, marsEntry } from './outward.js';
import { OUTWARD_START } from './solar-clock.js';
import { EARTH_DOT_POS, EARTH_SUNLIGHT, LUNAR_FRAME, MOON_DOT_OFFSET, MOON_EARTHSHINE, MOON_SUNLIGHT, SOLAR_EUROPE_FRAME, europeFrame } from './solar-light.js';

const L2_DISTANCE_KM = 1_500_000;

// The light stays fixed in the world through both the tribute and the
// transfer. Reorient only the cameras and displayed bodies at the cut.
const EARTH_POS = new T.Vector3(0, 0, 0);
const SUN_DIR = new T.Vector3(-.88, .18, .44).normalize();
const EUROPE_FRAME = europeFrame(SUN_DIR);
const CHAPTER_FRAME = EUROPE_FRAME.clone().multiply(SOLAR_EUROPE_FRAME.clone().invert());
// Keep the lunar distance in Earth radii continuous across the cut.
const MOON_POS = MOON_DOT_OFFSET.clone().applyQuaternion(CHAPTER_FRAME);
const MOON_RADIUS = .2724;

// The observing mission is shown at one phase of a schematic orbit.
// L2 is on the antisolar axis. Gaia is beside it, clear of Earth's shadow.
const L2_POS = SUN_DIR.clone().multiplyScalar(-10.5);
const MOON_ALTITUDE = MOON_POS.length() - 1;
const L2_ALTITUDE = L2_POS.length() - 1;
const L2_SIDE = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), L2_POS).normalize();
const L2_WIDTH = 1.60;
const GAIA_POS = L2_POS.clone().addScaledVector(L2_SIDE, -L2_WIDTH);
const GAIA_SCALE = 0.54; // Hero sunshield diameter in scene units (normalized disk = 1.0)
const GAIA_PRECESS_TILT_RAD = 45 * DEG2RAD; // Real ESA Gaia solar aspect angle

// Let Mars move in from the right while Gaia stays in view on the lit
// side of its shield. In the Solar System the orientation of the sky
// changes by CHAPTER_FRAME. Apply the same turn to the outgoing camera.
const departureEnd = (OUTWARD_START - 44) / 26;
const marsView = new T.Euler().setFromQuaternion(new T.Quaternion()
  .setFromEuler(new T.Euler(GAIA_EXIT.pitch * DEG2RAD, GAIA_EXIT.yaw * DEG2RAD, 0, 'YXZ'))
  .premultiply(CHAPTER_FRAME), 'YXZ');
const exitYaw = marsView.y / DEG2RAD;
const exitPitch = marsView.x / DEG2RAD;
const exitRoll = marsView.z / DEG2RAD;
const solarSide = new T.Vector3(0, 1, 0).applyQuaternion(CHAPTER_FRAME).cross(L2_POS).normalize();
const originShift = L2_SIDE.clone().sub(solarSide).multiplyScalar(L2_WIDTH);
// Time, yaw, pitch and roll in degrees, eye distance along the optical
// axis, lateral clearance in Earth radii and field of view.
const DEPARTURE = new ScaleTrack([
  [.770,   29.0, -13.3, .15, 1.30,   0, 40.9],
  [.781,   22.8, -15.1, .03, 1.21,   0, 40.7],
  [.795,    8.3, -18.4, -.1, 1.10,   0, 40.4],
  [.810,  -10.0, -21.2, -.3, 1.03,   0, 40.1],
  [.823,  -25.7, -23.6, -.4, 1.04,   0, 40],
  [.840,  -43.2, -25.6, -.5, 1.09,   0, 40.4],
  [.865,  -63.8, -23.6,   .5, 1.16,    0, 42],
  [.890,  -78.8, -19.8,  1.8, 1.22,    0, 44],
  [.915,  -90.1, -14.9,  4.3, 1.22, .075, 43],
  [.935,  -97.5, -10.6,  6.7, 1.18,  .22, 41],
  [.948, -101.8,  -7.9,  8.3, 1.14, .333, 39.6],
  [.960, -104.8,  -6.2,  9.0, 1.04,  .43, 38],
  [.970, exitYaw, exitPitch, exitRoll, .90, .52, 36.55],
  [.977, exitYaw, exitPitch, exitRoll, .69, .626, GAIA_EXIT.field],
  [.982, exitYaw, exitPitch, exitRoll, .475, GAIA_EXIT.side, GAIA_EXIT.field],
  [departureEnd, exitYaw, exitPitch, exitRoll, GAIA_EXIT.depth, GAIA_EXIT.side, GAIA_EXIT.field]
], { rest:true });

// Reusable scratch space keeps playback and random seeks allocation-free.
function makeDeparture() {
  const values = new Float64Array(DEPARTURE.size);
  const pose = new T.Euler(), turn = new T.Quaternion(), eye = new T.Vector3();
  return function apply(camera, u) {
    const weight = smooth(.779, .808, u);
    const [yaw,pitch,roll,depth,side,field] = DEPARTURE.sample(u, values);
    turn.setFromEuler(pose.set(pitch * DEG2RAD, yaw * DEG2RAD, roll * DEG2RAD, 'YXZ'));
    eye.set(side, 0, depth).applyQuaternion(turn).add(GAIA_POS)
      .addScaledVector(originShift, smooth(.927, .977, u));
    camera.position.lerp(eye, weight);
    camera.quaternion.slerp(turn, weight);
    camera.fov = lerp(camera.fov, field, weight);
  };
}

// The planet is already in the solar scene. Keep one map and one set of
// vertices. The preview has its own camera and light uniforms so a seek,
// a rehearsal or disposal can never change the other scene's state.
function makeMarsPreview(scene) {
  const entry = marsEntry();
  const root = new T.Group();
  root.name = 'Mars seen from Gaia';
  root.visible = false;
  root.position.copy(entry.position).sub(EARTH_DOT_POS).multiplyScalar(1 / 1.3).applyQuaternion(CHAPTER_FRAME);
  root.scale.setScalar(entry.radius / 1.3);
  const inverse = new T.Quaternion();
  let material = null, shell = null, owner = null;
  scene.add(root);

  function release() {
    shell?.removeFromParent();
    material?.dispose();
    shell = material = owner = null;
  }

  function bind(source) {
    release();
    const planet = source.shell, original = planet.material;
    // The solar actor may still be in Explore or the inbound layout.
    // Undo its radial frame before applying the frame of the departure.
    const axis = source.root.position.clone().sub(entry.sun);
    const frame = new T.Quaternion().setFromEuler(new T.Euler(
      -Math.atan2(axis.y, Math.hypot(axis.x, axis.z)), Math.atan2(axis.x, axis.z), 0, 'YXZ'));
    root.quaternion.copy(CHAPTER_FRAME).multiply(entry.frame).multiply(frame.invert())
      .multiply(source.root.quaternion);
    inverse.copy(root.quaternion).invert();
    const sun = entry.sun.clone().sub(entry.position).applyQuaternion(CHAPTER_FRAME)
      .applyQuaternion(inverse).normalize();
    const { distance, radius } = source.storyLight;
    const localSun = new T.Vector4(sun.x * distance, sun.y * distance, sun.z * distance, radius);
    material = new T.ShaderMaterial({
      name: 'Mars from Gaia',
      defines: { ...original.defines },
      vertexShader: original.vertexShader,
      fragmentShader: original.fragmentShader,
      uniforms: {
        ...original.uniforms,
        eye: { value: new T.Vector3() }, sun: { value: sun },
        drift: { value: 0 }, uLocalSun: { value: localSun }, uCasterCount: { value: 0 },
        // The heights belong to free flight. With its own share of 0 this globe keeps the look of the film.
        uRelief: { value: null }, uReliefShare: { value: 0 }
      }
    });
    shell = new T.Mesh(planet.geometry, material);
    shell.scale.copy(planet.scale);
    root.add(shell);
    owner = source;
  }

  function update(active, source, camera, time) {
    root.visible = Boolean(active && source && camera);
    if (!root.visible) return;
    if (owner !== source) bind(source);
    const u = material.uniforms;
    u.eye.value.subVectors(camera.position, root.position).applyQuaternion(inverse).divideScalar(root.scale.x);
    u.drift.value = time * .15 * .002;
  }

  function dispose() {
    release();
    root.removeFromParent();
  }

  return { root, update, dispose };
}

// Frame the final approach relative to the spacecraft. The same offsets
// work at every drawing scale used for the Earth to L2 overview.
function gaiaShot(u, x, y, z, tx, ty, tz, fov, roll) {
  const p = GAIA_POS;
  return [u, x + p.x, y + p.y, z + p.z, tx + p.x, ty + p.y, tz + p.z, fov, roll];
}

// Normalized progress u in [0, 1] -> [u, camX, camY, camZ, lookX, lookY, lookZ, fov, roll]
// Frames sunlit Europe cleanly on the left (clear of the right-side ESA Tribute card),
// lingers calmly for ~10 s, then glides past the cratered Moon to ESA Gaia at L2.
const ROUTE = new ScaleTrack([
  // Approach toward sunlit Earth & Europe
  [0.00,  0.22,  0.16,  3.15,  0.18,  0.00, 0.00, 42, -0.008],
  [0.07,  0.38,  0.06,  2.26,  0.36, -0.02, 0.00, 39, -0.004],
  // Calm tribute hold hovering over sunlit Europe (Portugal to Finland, UK to Greece)
  [0.24,  0.40,  0.02,  2.10,  0.38, -0.03, 0.00, 38,  0.000],
  [0.40,  0.34, -0.02,  2.14,  0.33, -0.03, 0.00, 38,  0.004],
  // A single pullback reveals Earth, the Moon and the orbit about L2.
  [0.48, -.55, .78, 5.60, .55, .22, 1.80, 44, .006],
  [0.56, 2.00, 2.1, 12.7, 3.9, -.1, -.90, 52, .000],
  gaiaShot(.64, -2.35, .83, 2.70, -.75, -.07, -1.30, 46, -.004),
  gaiaShot(.71,  -.35, .51, 1.32, -.10, -.02,  -.25, 42,  .006),
  gaiaShot(.76,   .72, .29, 1.12, -.12, -.03,  -.18, 41,  .004),
  gaiaShot(.83,  -.56, .43,  .82, -.02,    0,     0, 40, -.008),
  // Carry the eye round the payload at a safe distance. A straight
  // chord across this turn would pass almost directly over the pole.
  gaiaShot(.865,  .26, .57,  .90,    0,    0,     0, 41.5, -.003),
  gaiaShot(.90,   .94, .77,  .23,    0,  .01,     0, 43,  .000),
  gaiaShot(.95,  2.80,2.15, 3.20,    0,    0,     0, 49,  .000),
  gaiaShot(1,    6.60,4.15, 8.40,    0,    0,     0, 53,  .000)
]);

// Smooth logarithmic physical telemetry: [u, distToEarthKm, speedHintKmS]
const TELEMETRY = new ScaleTrack([
  [0.00,     4_800,   6.2],
  [0.08,     1_200,   0.9], // Calm pause over sunlit Europe
  [0.40,     1_200,   0.8],
  [0.56,   384_400,  32.0], // Moon
  [0.64,   940_000,  72.0], // L2 transfer
  [0.74, 1_500_000,   1.6], // Sun-Earth L2 halo orbit
  [0.90, 1_500_000,   1.2],
  [1.00, 4_200_000, 140.0]  // Departing toward the Milky Way
], { log: [0, 1] });

const _look = new T.Vector3();
const _upY = new T.Vector3(0, 1, 0);
const _downY = new T.Vector3(0, -1, 0);
const _qPrecess = new T.Quaternion();

// A smooth band one pixel wide. The line of the graphics interface crawls in steps when the camera moves. The renderer
// never leaves a band out, so it says where it stands.
function guide(line, what) {
  const band = steadyLine(line);
  band.geometry.computeBoundingSphere();
  band.userData.proof = drawn(what, OWN, { at: { still: true, thin: true } });
  return band;
}

// Subtle orbital arc passing through Moon's position around Earth.
function makeLunarOrbitArc(disposables) {
  const r = MOON_POS.length();
  const segs = 192;
  const uAxis = MOON_POS.clone().normalize();
  const vAxis = new T.Vector3().crossVectors(_upY, uAxis).normalize();
  const pts = new Float32Array(segs * 3);
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a) * r;
    const sa = Math.sin(a) * r;
    pts[i * 3] = uAxis.x * ca + vAxis.x * sa;
    pts[i * 3 + 1] = uAxis.y * ca + vAxis.y * sa;
    pts[i * 3 + 2] = uAxis.z * ca + vAxis.z * sa;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pts, 3));
  const mat = new T.ShaderMaterial({
    name: 'Lunar orbit arc',
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new T.Color(PALETTE.ivory) },
      uOpacity: { value: 0.06 }
    },
    vertexShader: `
      varying float vDist;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vDist;
      void main() {
        float a = uOpacity * smoothstep(0.6, 2.2, vDist);
        if (a < 0.001) discard;
        gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const loop = new T.LineLoop(geo, mat);
  loop.name = 'Lunar orbit arc';
  loop.renderOrder = -8;
  const band = guide(loop, 'the orbit of the Moon');
  disposables.push(band.geometry, mat);
  return { loop: band, mat };
}

// Whisper-thin dotted Earth -> L2 Gaia reference line fading in during the L2 transfer.
function makeL2DottedLine(disposables) {
  const dir = L2_POS.clone().sub(EARTH_POS).normalize();
  const totalDist = L2_POS.distanceTo(EARTH_POS);
  const start = EARTH_POS.clone().addScaledVector(dir, 1.18);
  const end = EARTH_POS.clone().addScaledVector(dir, totalDist);
  const segLen = start.distanceTo(end);
  const steps = 128;
  const pts = new Float32Array((steps + 1) * 3);
  const dist = new Float32Array(steps + 1);
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    pts[i * 3] = lerp(start.x, end.x, f);
    pts[i * 3 + 1] = lerp(start.y, end.y, f);
    pts[i * 3 + 2] = lerp(start.z, end.z, f);
    dist[i] = f * segLen;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pts, 3));
  geo.setAttribute('aDist', new T.BufferAttribute(dist, 1));
  const mat = new T.ShaderMaterial({
    name: 'L2 reference dotted line',
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new T.Color(PALETTE.gold) },
      uFade: { value: 0 },
      uLen: { value: segLen }
    },
    vertexShader: `
      attribute float aDist;
      varying float vDist;
      void main() {
        vDist = aDist;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uFade;
      uniform float uLen;
      varying float vDist;
      void main() {
        float cell = fract(vDist * 4.8);
        float dash = smoothstep(0.15, 0.28, cell) * (1.0 - smoothstep(0.56, 0.69, cell));
        float ends = smoothstep(0.0, 0.65, vDist) * (1. - smoothstep(uLen - .65, uLen, vDist));
        float a = dash * ends * uFade * 0.40;
        if (a < 0.001) discard;
        gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const dashes = new T.Line(geo, mat);
  dashes.name = 'L2 1.5M km reference line';
  dashes.renderOrder = -6;
  dashes.visible = false;
  const line = guide(dashes, 'the line to the place of Gaia');
  disposables.push(line.geometry, mat);
  return {
    line,
    setFade(f) {
      const a = clamp(f, 0, 1);
      line.visible = a > 0.001;
      mat.uniforms.uFade.value = a;
    }
  };
}

// Keep the full illustrative orbit outside the displayed Earth shadow.
// The selected phase passes through GAIA_POS. This is a closed guide,
// with exaggerated transverse dimensions for the compressed Earth scale.
function makeL2LissajousOrbit(disposables) {
  const n = L2_POS.clone().sub(EARTH_POS).normalize();
  const uAxis = L2_SIDE;
  const vAxis = new T.Vector3().crossVectors(n, uAxis).normalize();
  const segs = 192;
  const pts = new Float32Array(segs * 3);
  const phaseAttr = new Float32Array(segs);
  const ay = 1.36;
  const az = .42;
  const p = new T.Vector3();
  for (let i = 0; i < segs; i++) {
    const f = i / segs;
    const a = f * Math.PI * 2;
    const lx = -Math.cos(a) * L2_WIDTH;
    const ly = Math.sin(a) * ay;
    const lz = Math.sin(2 * a) * az;
    p.copy(L2_POS)
      .addScaledVector(uAxis, lx)
      .addScaledVector(vAxis, ly)
      .addScaledVector(n, lz);
    pts[i * 3] = p.x;
    pts[i * 3 + 1] = p.y;
    pts[i * 3 + 2] = p.z;
    phaseAttr[i] = f;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pts, 3));
  geo.setAttribute('aPhase', new T.BufferAttribute(phaseAttr, 1));
  const mat = new T.ShaderMaterial({
    name: 'Gaia L2 Lissajous orbit loop',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uColBase: { value: new T.Color('#8ec8f6') },
      uColGold: { value: new T.Color(PALETTE.gold) },
      uFade: { value: 0 },
      uTime: { value: 0 }
    },
    vertexShader: `
      attribute float aPhase;
      varying float vPhase;
      void main() {
        vPhase = aPhase;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColBase;
      uniform vec3 uColGold;
      uniform float uFade;
      uniform float uTime;
      varying float vPhase;
      void main() {
        float dGaia = min(vPhase, 1.0 - vPhase);
        float nearGaia = exp(-dGaia * 16.0);
        float pulsePos = fract(uTime * 0.055);
        float dPulse = abs(vPhase - pulsePos);
        dPulse = min(dPulse, 1.0 - dPulse);
        float pulse = exp(-dPulse * 24.0) * 0.35;
        vec3 col = mix(uColBase, uColGold, nearGaia * 0.72 + pulse * 0.35);
        float a = (0.30 + nearGaia * 0.48 + pulse) * uFade;
        if (a < 0.002) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const orbit = new T.LineLoop(geo, mat);
  orbit.name = 'Gaia L2 Lissajous orbit';
  orbit.renderOrder = -5;
  orbit.visible = false;
  const loop = guide(orbit, 'the path of Gaia');
  disposables.push(loop.geometry, mat);
  return {
    loop,
    set(f, t) {
      const a = clamp(f, 0, 1);
      loop.visible = a > 0.002;
      mat.uniforms.uFade.value = a;
      mat.uniforms.uTime.value = t;
    }
  };
}

function phaseLabel(u) {
  if (u < 0.44) return 'Europe · ESA Gaia Tribute';
  if (u < 0.60) return 'Moon · 384,400 km';
  if (u < 0.72) return 'Transfer to Sun-Earth L2';
  if (u < 0.94) return 'ESA Gaia · L2 orbit model';
  return 'Departing to the Milky Way';
}

export async function createEarthGaiaScene({
  lean = false,
  load,
  maxAniso = 4,
  renderer: initialRenderer = null,
  scene: providedScene = null
} = {}) {
  const scene = providedScene || new T.Scene();
  if (!scene.name) scene.name = 'Earth Moon and Gaia';
  scene.background = new T.Color(0.00061, 0.00092, 0.0025);

  const hi = !lean;
  const yieldTick = () => new Promise(r => setTimeout(r, 12));
  const disposables = [];
  // GLOBE_LEAN samples night lights in red and water in green. Only the
  // full shader uses blue for relief. RG8 is a core WebGL 2 upload format.
  const gl = lean && initialRenderer?.capabilities?.isWebGL2 ? initialRenderer.getContext?.() : null;
  const surfaceOptions = {
    anisotropy: maxAniso,
    rgOnly: gl?.RG8 != null && gl.RG != null && !gl.isContextLost?.()
  };

  // Earth (zero ground tiles, renderOrder = -200 set inside Globe).
  // Centered on Central Europe (50.5 N, 11.5 E) so east -> +X, north -> +Y, up -> +Z.
  const globe = new Globe({
    day: plainMap('#27415e', disposables),
    projection: { latitude: 50.5, longitude: 11.5 },
    tiles: [],
    sun: SUN_DIR,
    lean,
    wind: EARTH_WIND,
    nightPower: 1.75,
    sunPower: EARTH_SUNLIGHT,
    airPower: 1.12,
    cloudAlbedo: EARTH_CLOUDS.albedo,
    cloudGap: { ...EARTH_CLOUDS.gap, amount: 0 },
    groundMix: 0
  });
  const { east, south, up } = globe.frame;
  const north = south.clone().negate();
  const basis = new T.Matrix4().makeBasis(east, north, up);
  globe.quaternion.setFromRotationMatrix(basis).invert();
  const baseGlobeQuat = globe.quaternion.clone();
  globe.quaternion.copy(baseGlobeQuat);

  // Attach the 23 ESA Member State beacons + Gaia hub arcs directly to the Globe
  // so every marker rotates in exact pixel lock with the Earth texture.
  const europeOverlay = buildEuropeOverlay();
  europeOverlay.group.userData.proof = drawn('borders, marks and arcs over Europe', FROM.borders);
  globe.add(europeOverlay.group);
  scene.add(globe);
  await yieldTick();

  // Moon (physically scaled radius 0.2724 relative to Earth = 1.0).
  const moonGeo = new T.SphereGeometry(MOON_RADIUS, lean ? 72 : 160, lean ? 48 : 112);
  const moonMat = new MoonMaterial({
    day: plainMap('#a09b97', disposables),
    sun: SUN_DIR,
    sunPower: MOON_SUNLIGHT,
    earthshine: MOON_EARTHSHINE * (.5 + .5 * SUN_DIR.dot(MOON_POS) / MOON_POS.length()),
    relief: 1.26
  });
  const moon = new T.Mesh(moonGeo, moonMat);
  moon.name = 'Moon';
  moon.position.copy(MOON_POS);
  moon.quaternion.multiplyQuaternions(CHAPTER_FRAME, LUNAR_FRAME);
  // The lunar prime meridian stays towards Earth. Restrict its faint
  // reflected fill to the hemisphere that can see the planet.
  const earthDistance = (MOON_POS.length() / MOON_RADIUS).toFixed(6);
  moonMat.fragmentShader = moonMat.fragmentShader.replace('lunarLight.y*',
    `lunarLight.y * max(0., dot(normalize(localNormal), normalize(vec3(${earthDistance}, 0., 0.) - localNormal))) *`);
  scene.add(moon);
  disposables.push(moonGeo, moonMat);

  // Faint orbital arc, dotted L2 reference line & 3D Lissajous halo loop at L2.
  const lunarArc = makeLunarOrbitArc(disposables);
  const l2Line = makeL2DottedLine(disposables);
  const l2Lissajous = makeL2LissajousOrbit(disposables);
  scene.add(lunarArc.loop, l2Line.line, l2Lissajous.loop);

  // ESA Gaia spacecraft assembly at L2.
  const gaiaGroup = new T.Group();
  gaiaGroup.name = 'ESA Gaia at L2';
  gaiaGroup.position.copy(GAIA_POS);
  gaiaGroup.scale.setScalar(GAIA_SCALE);

  // Precession group aligns local -Y (sunshield underside) toward SUN_DIR, tilted 45 deg
  // to match Gaia's real scanning law while catching dramatic raking light on the payload.
  const gaiaPrecessGroup = new T.Group();
  gaiaPrecessGroup.name = 'Gaia precession frame';
  const qSunAlign = new T.Quaternion().setFromUnitVectors(_downY, SUN_DIR);
  const tiltAxis = new T.Vector3().crossVectors(_upY, SUN_DIR).normalize();
  const qTilt45 = new T.Quaternion().setFromAxisAngle(tiltAxis, GAIA_PRECESS_TILT_RAD);
  const basePrecessQuat = new T.Quaternion().multiplyQuaternions(qTilt45, qSunAlign);
  gaiaPrecessGroup.quaternion.copy(basePrecessQuat);
  // The film shows hours, and this axis needs 63 days for one round. There it stands still.
  const filmFrame = new T.Quaternion().setFromAxisAngle(SUN_DIR, -.18).multiply(basePrecessQuat);

  // Spacecraft and lines of sight turn together. The lines leave through the two openings of the tent.
  const sight = createSightLines({ first: PALETTE.kaptonCore, second: PALETTE.ice, line: PALETTE.ivory });
  const gaiaSpinGroup = new T.Group();
  gaiaSpinGroup.name = 'Gaia spin frame';
  sight.group.userData.proof = drawn('the two directions in which Gaia looked', FROM.gaiaMission, { note: 'The two pale beams show where Gaia looked, it sent out no light.', at: { still: true, thin: true } });
  gaiaSpinGroup.add(sight.group);
  disposables.push(sight);
  gaiaPrecessGroup.add(gaiaSpinGroup);
  gaiaGroup.add(gaiaPrecessGroup);
  scene.add(gaiaGroup);

  let disposed = false;

  // The scene opens with a plain Earth and Moon. Every image takes its place when it arrives.
  const image = (path, srgb, width, options = { anisotropy: maxAniso }) => signal =>
    load(path, srgb, width, { ...options, signal });
  const onGlobe = (name, request) => optionalAsset({ request: twice(request), use(map) { globe.setMaps({ [name]: map }); } });
  const onMoon = (name, request) => optionalAsset({ request: twice(request), use(map) { moonMat.setMaps({ [name]: map }); } });
  const day = onGlobe('day', hi
    ? either(image('space/earth-day.webp', true, 4096), image('space/earth-day-2k.webp', true, 2048))
    : either(image('space/earth-day-2k.webp', true, 2048), image('space/earth-day.webp', true, 2048)));
  const surface = onGlobe('surface', hi
    ? either(image('space/earth-surface.webp', false, 4096, surfaceOptions), image('space/earth-surface-2k.webp', false, 2048, surfaceOptions))
    : either(image('space/earth-surface-2k.webp', false, 2048, surfaceOptions), image('space/earth-surface.webp', false, 2048, surfaceOptions)));
  const clouds = cloudsOfEarth(load, lean, { anisotropy: maxAniso }, map => globe.setMaps({ clouds: map }));
  const lunar = onMoon('day', image('space/moon.webp', true, lean ? 1024 : 2048));
  const lunarHeight = onMoon('height', image('space/moon-height.webp', false, lean ? 1024 : 2048));
  const assets = [day, surface, clouds, lunar, lunarHeight, europeOverlay.borders];
  // Request them all at once. Nothing on stage waits for them.
  const pictures = Promise.all(assets.map(asset => within(asset.ask(), IMAGE_LIMIT)));

  // The spacecraft is drawn in code and never waits for a file. It is built in small steps while the images come.
  const craft = await buildGaiaCraft({ sun: SUN_DIR, lean });
  gaiaSpinGroup.add(craft.root);
  if (craft.smooth) { gaiaSpinGroup.add(craft.picture); craft.smooth.attach(scene); }
  disposables.push(craft);
  await yieldTick();

  /** What the panel and the picture caption say about Earth, the Moon or the spacecraft. */
  function getImageState(key) {
    return key === 'gaia' ? 'ready' : (key === 'moon' ? lunar : day).state;
  }
  /** An arrival asks again for whatever is missing there and waits only a moment. */
  async function prepareView(key) {
    if (disposed || key === 'gaia') return;
    await within(Promise.all(assets.map(askForArrival)), ARRIVAL_LIMIT);
  }

  const bodies = [
    { c: EARTH_POS.clone(), r: 1.03 },
    { c: MOON_POS.clone(), r: MOON_RADIUS + 0.03 },
    { c: GAIA_POS.clone(), r: GAIA_SCALE * 0.58 }
  ];

  const depart = makeDeparture();
  const marsPreview = makeMarsPreview(scene);
  disposables.push(marsPreview);
  const routeRow = new Float64Array(ROUTE.size);
  const telRow = new Float64Array(TELEMETRY.size);
  const qEarthSpin = new T.Quaternion();
  const qShot = new T.Quaternion();
  const europeView = {
    p: new T.Vector3(.28, .04, 2.18).applyQuaternion(EUROPE_FRAME).toArray(),
    t: new T.Vector3(.20, -.02, 0).applyQuaternion(EUROPE_FRAME).toArray()
  };
  let lastU = 0;

  // The Story comes home past the Sun, so only the film has a Sun here.
  let sunBody = null, sunNear = -1;
  function drawSun(on, time, camera, height) {
    if (!on || !camera) { if (sunBody) sunBody.root.visible = false; return; }
    if (!sunBody) {
      sunBody = makeStarAsset({ radius: SUN_ON_THE_WAY.radius, bpRp: .82, absG: 4.67, archetype: 'solar-g', lean, name: 'The Sun on the way home', seed: 5772, diffraction: .14, starOrder: 1, coronaOrder: 2,
        track(o) { if (typeof o?.dispose === 'function') disposables.push(o); return o; } });
      sunBody.root.position.copy(SUN_DIR).multiplyScalar(SUN_ON_THE_WAY.distance);
      sunBody.glint.userData.shine.value = SHINE.alone; // As calm as the other stars of the film
      proveSun(sunBody, getGlobalStarFilter);
      scene.add(sunBody.root);
    }
    sunBody.root.visible = true;
    const near = smooth(7.9, 2.8, camera.position.distanceTo(sunBody.root.position) / SUN_ON_THE_WAY.radius);
    if (Math.abs(near - sunNear) > .002) { applyCanonicalSun(sunBody, { near }); sunNear = near; }
    sunBody.bodyMat.uniforms.uIntensity.value = .94;
    sunBody.closeUp = false; // The film passes low over the Sun and keeps its picture
    sunBody.update(time, camera, height);
  }

  function update(uRaw, timeRaw, ctx = {}) {
    const u = clamp(Number.isFinite(uRaw) ? uRaw : 0, 0, 1);
    const time = Number.isFinite(timeRaw) ? timeRaw : 0;
    lastU = u;

    const { camera, lens, glare, sky, portrait = 0, free = false } = ctx;
    const leaving = !free && ctx.journey === 'outward';
    const join = leaving ? smooth(.960, .982, u) : 0;
    const isFree = !!free;
    const film = ctx.film ?? null; // the Story film sets the camera, the beams and the turning itself

    if (!isFree && camera) {
      const smoothStep = 0.008 * smooth(0, 0.04, u) * smooth(1, 0.96, u);
      const [cx, cy, cz, lx, ly, lz, fov, roll] = ROUTE.sample(u, routeRow, smoothStep);
      camera.position.set(cx, cy, cz);
      camera.lookAt(_look.set(lx, ly, lz));
      camera.rotateZ(roll);
      qShot.identity().slerp(EUROPE_FRAME, 1 - smooth(.40, .56, u));
      camera.position.applyQuaternion(qShot);
      camera.quaternion.premultiply(qShot);
      camera.fov = fov + portrait * 12;
      if (leaving && u > .779) depart(camera, u);

      const dEarth = Math.max(0.05, camera.position.distanceTo(EARTH_POS) - 1.0);
      const dMoon = Math.max(0.05, camera.position.distanceTo(MOON_POS) - MOON_RADIUS);
      const dGaia = Math.max(0.05, camera.position.distanceTo(GAIA_POS) - GAIA_SCALE * 0.5);
      const nearest = Math.min(dEarth, dMoon, dGaia);
      camera.near = clamp(nearest * 0.035, 0.012, 0.14);
      camera.far = Math.max(90, camera.position.length() * 4.5 + 40);
    }

    marsPreview.update(leaving && u > .810, ctx.departureMars, camera, time);

    // Deterministic subtle drift over Europe so seeking always frames Europe cleanly.
    globe.time = time;
    const spinAngle = isFree ? time * 0.0008 : (u - 0.24) * 0.085;
    qEarthSpin.setFromAxisAngle(_upY, spinAngle);
    globe.quaternion.copy(baseGlobeQuat).multiply(qEarthSpin).premultiply(EUROPE_FRAME);

    // Clear the sky over Europe only, for the tribute map. All other clouds
    // stay as measured, and the Sun stays fixed.
    const dEarthCam = camera ? camera.position.distanceTo(EARTH_POS) : 3.0;
    globe.cloudGapAmount = film ? 0 : isFree ? smooth(4.6, 2.6, dEarthCam) : 1 - smooth(.42, .56, u);

    const europeFade = film ? 0 : isFree
      ? smooth(4.2, 2.7, dEarthCam)
      : smooth(0.015, 0.085, u) * (1 - smooth(0.38, 0.45, u));
    europeOverlay.set(europeFade, time);

    // Gaia spins around its true symmetry axis (+Y) while slowly precessing at 45 deg around Sun
    // (real Gaia spins every 6 h and precesses every 63 days, so precession stays gentle).
    // Introduce the enlarged spacecraft with its guide, clear of the
    // Europe map. In free flight its inspection scale remains fixed.
    const magnification = isFree ? 1 : smooth(.40, .52, u);
    gaiaGroup.visible = magnification > .001;
    gaiaGroup.scale.setScalar(GAIA_SCALE * Math.max(.001, magnification));
    craft.fit(gaiaGroup.scale.x);
    if (film) gaiaPrecessGroup.quaternion.copy(filmFrame);
    else gaiaPrecessGroup.quaternion.multiplyQuaternions(_qPrecess.setFromAxisAngle(SUN_DIR, -0.18 + time * 0.004), basePrecessQuat);
    gaiaSpinGroup.rotation.y = film ? film.turn : 0.65 + time * 0.24;

    // The two lines of sight fade in during the approach and the orbit around Gaia.
    sight.arc = !film;
    const beamFade = film ? film.scan : isFree ? 0.96 : smooth(0.60, 0.72, u) * (1 - 0.25 * smooth(0.95, 1.0, u));
    sight.set(beamFade * (1 - join));
    drawSun(!!film?.sun, time, camera, film?.height);

    // Keep the map clear until the pullback reveals the Moon and L2.
    const lunarFade = film ? 0 : isFree ? 1 : smooth(.38, .48, u) * (1 - smooth(.92, .98, u));
    lunarArc.loop.visible = lunarFade > .001;
    lunarArc.mat.uniforms.uOpacity.value = .06 * lunarFade;
    const l2Fade = film ? 0 : isFree
      ? 0.56
      : smooth(0.38, 0.48, u) * lerp(1.0, 0.42, smooth(0.70, 0.78, u)) * (1 - smooth(0.92, 0.98, u));
    l2Line.setFade(l2Fade);
    const lissFade = film ? 0 : isFree
      ? 0.80
      : smooth(0.44, 0.54, u) * lerp(0.95, 0.66, smooth(0.76, 0.88, u)) * (1 - smooth(0.94, 0.99, u));
    l2Lissajous.set(lissFade, time);

    // Atmosphere & post-processing polish.
    if (sky?.set) {
      sky.set(lerp(0.68 + 0.18 * smooth(0.45, 0.88, u), .72, join));
    }
    if (lens) {
      lens.exposure = lerp(0.98, 1.03, smooth(0.0, 0.55, u));
      lens.bloom = lerp(0.18, 0.14, smooth(0.0, 0.50, u)) + 0.05 * smooth(0.56, 0.72, u);
      if (lens.uniforms?.knee) lens.uniforms.knee.value = lerp(1.10, 0.88, smooth(0.0, 0.60, u));
      lens.sharpness = 0.25;
      lens.grade?.set?.(1.02, 1.04 + .01 * join, 0, 0.10);
      if (join > 0) {
        lens.exposure = lerp(lens.exposure, 1.02, join);
        lens.sharpness = lerp(lens.sharpness, .24, join);
        if (lens.uniforms?.knee) lens.uniforms.knee.value = lerp(.88, .56, join);
      }
    }
    if (glare) glare.strength = 0;
    ctx.lights = [];

    if (isFree && camera) {
      const dE = camera.position.distanceTo(EARTH_POS);
      const dM = camera.position.distanceTo(MOON_POS);
      const dG = camera.position.distanceTo(GAIA_POS);
      const alt = Math.max(0, dE - 1.0);
      // Interpolate between the displayed lunar orbit and the L2 marker.
      const distToEarthKm = alt < MOON_ALTITUDE
        ? lerp(400, 384_400, Math.pow(alt / MOON_ALTITUDE, 1.85))
        : lerp(384_400, L2_DISTANCE_KM, (alt - MOON_ALTITUDE) / (L2_ALTITUDE - MOON_ALTITUDE));
      let label = 'Earth-Moon System';
      if (dG < 3.5) label = 'ESA Gaia · L2 orbit model';
      else if (dM < 1.8) label = 'Moon · 384,400 km';
      else if (dE < 3.0) label = 'Earth · Europe';
      return { label, distToEarthKm, speedHintKmS: clamp(alt * 14, 1.2, 320), europeFade };
    }

    const [distToEarthKm, speedHintKmS] = TELEMETRY.sample(u, telRow);
    if (leaving && u > .90) {
      return { label:u < .971 ? 'ESA Gaia · L2 orbit model' : 'Departing towards Mars',
        distToEarthKm:L2_DISTANCE_KM, speedHintKmS, europeFade };
    }
    return { label: phaseLabel(u), distToEarthKm, speedHintKmS, europeFade };
  }

  function before(uRaw, timeRaw, ctx = {}) {
    const u = clamp(Number.isFinite(uRaw) ? uRaw : lastU, 0, 1);
    const time = Number.isFinite(timeRaw) ? timeRaw : 0;
    globe.time = time;
    gaiaGroup.updateMatrixWorld();
    void u;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const asset of assets) asset.forget();
    europeOverlay.dispose();
    globe.removeFromParent();
    globe.dispose();
    moon.removeFromParent();
    lunarArc.loop.removeFromParent();
    l2Line.line.removeFromParent();
    l2Lissajous.loop.removeFromParent();
    gaiaGroup.removeFromParent();
    for (const item of disposables) {
      item?.dispose?.();
    }
    if (!providedScene) {
      scene.clear();
    }
  }

  return {
    scene,
    update,
    before,
    bodies,
    gaiaGroup,
    frame: CHAPTER_FRAME,
    places: { earth: EARTH_POS, moon: MOON_POS, gaia: GAIA_POS, sun: SUN_DIR, frame: filmFrame },
    departureMars: marsPreview.root,
    europeView,
    get hasClouds() { return globe.material.uniforms.loaded.value.z > 0; },
    projectEuropePins: (camera, width, height) => europeOverlay.projectPins(globe, camera, width, height),
    europeAnchor: (out) => europeOverlay.anchorWorld(globe, out),
    pictures,
    getImageState,
    prepareView,
    // Another scene is in the view now. The next picture of this one makes the target of the smooth edges again.
    leave() { craft.smooth?.release(); },
    dispose,
    report: () => ({
      gaiaTriangles: craft.triangles,
      cloud: globe.cloudOpacity,
      cloudGap: globe.cloudGapAmount,
      l2DistanceKm: L2_DISTANCE_KM
    })
  };
}
