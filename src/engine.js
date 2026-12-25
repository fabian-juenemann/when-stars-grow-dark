// Core Salt 2.0 WebGL Documentary Engine:
// - Native HiDPI 1920x914 via LensPass.setSubrect(true) + Stage.setSubrect(...)
// - 64-bit Float64 galactocentric camera coordinates (RTE double-single star cloud)
// - Silent background streaming of Solar System, Earth/Moon & the Gaia spacecraft during Act 1
// - Seamless exponential warp flight to any highlight case (with live km/s -> Mly/s readout)
// - Scale-aware Free-Flight exploration & 7-act documentary timeline

import * as T from 'three';
import { Stage } from '/saltkit/engine/runtime.js';
import { createGpuSampleCursor } from '/saltkit/engine/gpu-samples.js';
import { createStagePrewarmer } from '/saltkit/engine/prewarm.js';
import { compileForTarget, passTarget } from '/saltkit/engine/context.js';
import { captureCanvasPng } from '/saltkit/engine/screenshot.js';
import { createCubemapSky } from '/saltkit/engine/cubemap-sky.js';
import { features, chooseProfile } from '/saltkit/engine/capabilities.js';
import { DeviceBudget } from '/saltkit/engine/device-budget.js';
import { LensPass } from '/saltkit/engine/lens.js';
import { LensGlare } from '/saltkit/engine/glare.js';
import { StillImage } from '/saltkit/engine/still-image.js';
import { ToneCurve } from '/saltkit/engine/tone.js';
import { createOpeningFlight, OPENING_RATE, OPENING_EXIT_RATE, OPENING_SECONDS, openingTime, openingFrame } from './opening-flight.js';
import { STORY_TAIL } from './story-score.js';
import { HOMEWARD_SECONDS, SOLAR_LINE, SOLAR_RATE, solarElapsed, solarFrame, solarProgress, isOutward,
  OUTWARD_LINE, OUTWARD_START, outwardFrame, outwardProgress, journeyLabel } from './solar-clock.js';
import { startAtlasPreload } from './atlas-preload.js';
import { BlockEncoder } from '/saltkit/engine/block-textures.js';
import { ImageBank, uploadViaImageBitmap } from '/saltkit/engine/image-bank.js';
import { imagePolicy } from '/saltkit/engine/image-policy.js';
import { Panorama } from '/saltkit/engine/travel-camera.js';
import { ScaleTrack, ScaleFlight, scaleFlightStep, scaleFlightDistance } from '/saltkit/engine/scale-track.js';
import { clamp, smooth, lerp, damp, MiB } from '/saltkit/engine/math.js';
import { fitVerticalFov, computePixelBudget } from '/saltkit/engine/viewport.js';
import {
  SITE, STATS, FEATURES, GALAXY_RADIUS_LY, SOLAR_X, SOLAR_Y, SOLAR_Z, equToGal,galToGalaxyUnits,
  KM_PER_AU, KM_PER_LY, fmtInt, bpRpToRgb
} from './config.js';
import { surveyPose, isSurveyRow } from './charted-galaxies.js';
import { setSunMapLoader } from './sun-maps.js';
import { setSunCoronaLoader, sunMissing, sunView } from './sun-corona.js';
import { getShownProximaView, proximaClimateState, setProximaClimateLoader } from './proxima-climate.js';
import { createNucleusRehearsal } from './survey-nucleus.js';
import { rehearseBlackHoleApproach } from './black-hole-stage.js';
import { flightLesson } from './explore-guide.js';
import { createChartControls, surveyClass } from './chart-controls.js';
import { surveyName } from './galaxy-record.js';
import { planFlight, sampleFlight, planChartFlight, chartModelGain } from './cosmic-flight.js';
import { SOLAR_INFO } from './solar-info.js';
import { NEIGHBOUR_MAPS, describeNeighbours } from './neighbour-maps.js';
import { captionOf, bodyLayer, earthLayer, GAIA } from './picture-caption.js';
import { shiftWith } from './pixel-shift.js';
import { starProof } from './proof-causes.js';
import { skyProof } from './proof-sources.js';
import { createProofMode } from './proof-mode.js';
import { NEIGHBOURS, neighbourView, galaxyAtPointer, bindLocalGalaxyPins } from './local-group.js';
import { createCosmicScene } from './scene-cosmic.js';
import { createStoryFilm, SUN_ON_THE_WAY } from './story-film.js';
import { createVisitLine } from './visit-line.js';
import { createFlightStars } from './flight-stars.js';
import { CLUSTER_POSITIONS } from './cluster-positions.js';
import { PLANCK_FIELD } from './planck-field.js';
import { scaleState, mapLimits, viewCaption, localText, HORIZON_RADIUS, LAST_SCATTER_RADIUS } from './cosmic-scale.js';
import { skyVeil, WEB_VIEW } from './journey-light.js';
import { lastG } from './observations.js';
import { createExploreRest } from './explore-rest.js';
import { createCalm, createFlightCheck, createFlightDetail, dustShare, within as inParts } from './calm.js';
import { starSetView } from './star-set-view.js';
import { discoveryView } from './discovery.js';
import { captureStarView } from './star-projection.js';
import { hasPlace } from './gaia-stars.js';
import { forgetLostObjects } from './lost-objects.js';
import { ESA_CONTEXT, SUN_LANDMARK, ALPHA_CEN_LANDMARK } from './esa-context.js';
import { SCALE_GIANTS_LANDMARK } from './stage-scale-giants.js';
import { FILTER_BY_KEY, OBSERVATIONAL_DIP_STAGES, MODEL_LABELS } from './pk1895-data.js';
import { ARRIVAL_LIMIT, twice, within } from './optional-asset.js';
import { filmRows, firstCause, gasAddsLight } from './star-facts.js';
import { spokenLine } from './star-voice.js';
import { setGlobalStarFilter, getGlobalStarFilter, onStarFilterChange, getSharedStarResources } from './star-assets.js';

const nextFrame = () => new Promise(r => requestAnimationFrame(r));

// Act 1 cosmic web (~500 Mly) -> Virgo/Laniakea (~54 Mly) -> Local Group (~2.5 Mly) -> warped Milky Way -> Orion spur (t = 0..28 s)
// [t, dist, az, el, aimX, aimY, aimZ, fov, roll]
// Act 1 cosmic approach (t = 0..28 s): Observable Universe (Planck 2018 CMB) -> Cosmic Web ->
// Virgo/Laniakea -> Local Group (with Andromeda M31) -> Magellanic Clouds -> warped Milky Way -> Orion Spur -> Solar System
const act1Track = new ScaleTrack([
  [0.0,  1880,   0.62,  0.31,  0.00,  0.000,   0.00, 50, -0.02],
  [1.4,  1700,   0.65,  0.33,  0.00,  0.000,   0.00, 50, -0.02],
  [3.0,   680,   0.72,  0.36, -2.00,  1.500,  -3.00, 50, -0.03],
  [5.6,   240,   0.85,  0.40, -6.00,  4.000,  -8.00, 50, -0.02],
  [8.4,    82,   0.98,  0.30, -2.00,  1.800,  -2.00, 48, -0.01],
  [10.6,   36,   0.90,  0.10,  9.50, -7.000,  15.00, 47,  0.00],
  [12.4,  5.20,  1.42,  0.18,  0.10, -0.050,   0.20, 44,  0.00],
  [15.6,  2.55,  1.48,  0.15,  0.02,  0.000,   0.00, 42,  0.00],
  [19.2,  2.15,  1.34,  0.22,  0.10,  0.000,   0.01, 42, -0.02],
  [22.4,  0.88,  1.24,  0.36,  0.36,  0.001,   0.01, 46, -0.02],
  [25.6,  0.18,  1.50,  0.14,  SOLAR_X, SOLAR_Y, SOLAR_Z, 52, -0.01],
  [28.0,  0.006, 1.57,  0.02,  SOLAR_X, SOLAR_Y, SOLAR_Z, 52,  0.00]
], { log: [0] });

// Measured 50 ms speech-envelope map for audio/c01_01.mp3 (29.20 s) -> act1Track timeline (0.9..11.8 s)
const C01_01_MAP = [
  [0.0,  0.90],
  [3.0,  1.38],  // "Our observable universe." + awe pause
  [9.6,  2.95],  // "Ninety-three billion light-years across, ringed by the oldest light..."
  [14.0, 5.20],  // "Inside, galaxies weave across the cosmic web,"
  [17.8, 7.60],  // "gathering into vast clusters like frost in the dark."
  [23.4, 9.60],  // "Each faint point holds billions of suns, burning in silence."
  [26.6, 10.90], // "We drift inward, through our local group,"
  [29.2, 11.80]  // "past Andromeda, toward home."
];
function mapSpeechToTrack(pairs, vCt) {
  if (vCt <= pairs[0][0]) return pairs[0][1];
  for (let i = 1; i < pairs.length; i++) {
    if (vCt <= pairs[i][0]) {
      const f = (vCt - pairs[i - 1][0]) / Math.max(1e-4, pairs[i][0] - pairs[i - 1][0]);
      return lerp(pairs[i - 1][1], pairs[i][1], f);
    }
  }
  return pairs[pairs.length - 1][1];
}

// Acts 3-5 Galactic survey orbit (t = 70..194 s)
// Pulls back during Act 3 so the ENTIRE 3D 1,788-region full-sky HEALPix dome enclosing the Milky Way
// sits cleanly uncropped left-of-center, then climbs to a high-oblique angle in Acts 4-5 so
// the 46,337 stars spread out clearly across the frame during the filtering cascade.
const surveyTrack = new ScaleTrack([
  [70,   0.045,  1.40,  0.20,  SOLAR_X, SOLAR_Y, SOLAR_Z, 56, 0.00],
  [74,   1.65,   1.12,  0.34,  0.34,   -0.020,  -0.36,    48, -0.01],
  [82,   3.78,   0.92,  0.38,  0.44,   -0.080,  -0.56,    46, 0.00],
  [94,   3.92,   0.60,  0.42,  0.58,   -0.080,  -0.40,    46, 0.00],
  [106,  3.10,   0.32,  0.64,  0.52,   -0.020,  -0.18,    45, 0.00],
  [128,  2.14,  -0.22,  0.76,  0.38,    0.000,   0.06,    44, -0.01],
  [146,  1.92,  -0.76,  0.90,  0.34,    0.000,   0.12,    44,  0.00],
  [158,  1.78,  -1.16,  1.08,  0.44,   -0.010,   0.06,    45,  0.00],
  [174,  1.54,  -1.52,  1.24,  0.52,   -0.020,  -0.06,    46,  0.00],
  [194,  1.26,  -1.90,  1.30,  0.55,   -0.020,  -0.10,    46,  0.00]
], { log: [0] });

// Act 7 Your Turn pull-out over the study's stars (t = 242..270 s)
const finaleTrack = new ScaleTrack([
  [242,  0.30,   0.85,  0.24,  SOLAR_X, SOLAR_Y, SOLAR_Z, 48, 0.00],
  [254,  1.42,   1.08,  0.32,  0.20,    0.000,   0.00,    46, 0.00],
  [270,  2.55,   1.16,  0.26,  0.08,   -0.060,   0.00,    45, 0.00]
], { log: [0] });

// Scenes that run once from their beginning to their end, and those of them that are an event.
const EVENTS = new Set(['worlds-collide', 'comet-swarm', 'breaking-planet']), WHOLE_SWEEP = new Set([...EVENTS, 'triple-system', 'quadruple-system', 'tilting-orbit', 'dust-ring', 'hot-companion']);

const eventStart = dip => (dip + 0.58) % 1;

export async function createEngine(canvas, {
  narration,
  cases,
  shortlist = [],
  manifest,
  lightcurves = null,
  getLightcurve = null,
  ensureLightcurve = null,
  ensureZtfLightcurves = null,
  hud,
  audio,
  start = 0,
  paused = false,
  lean = false,
  initialEdition = 'story',
  // Awaited before heavy graphics work while the scenes are built. The opening delays it during its fades.
  calm = () => {},
  // The start screen waits for the film. Its scenes are prepared while the interface still rehearses.
  prepare = false
}) {
  hud.setProgress(8, 'Initializing WebGL2 optics...');

  const initBudget = computePixelBudget(
    canvas.clientWidth || window.innerWidth || 1280,
    canvas.clientHeight || window.innerHeight || 720,
    window.devicePixelRatio || 1,
    { lean, desktopCeiling: 1_920_000, leanCeiling: 1_382_400 }
  );
  const stage = new Stage({ canvas, offscreen: true, measure: true, minFps: 30, adaptive: true, maxPixels: initBudget.maxPixels });
  const { renderer, camera, dimensions } = stage;
  const warmJobs = new Set();
  // When the view last changed: a chosen place, a new scene, the last frame of a flight or a restored context. Infinity
  // until the loading screen has gone. `travels` counts the chosen places that still load.
  let opened = Infinity, travels = 0;
  const unsettle = () => { opened = Math.max(opened, performance.now()); };
  const travel = async way => { travels++; try { return await way(); } finally { travels--; unsettle(); } };
  let rewarmSky=null, resetWarmState=null, warmStill=null, warmEpoch=0;
  stage.onContext=lost=>{
    if(lost){
      warmEpoch++;
      for (const job of warmJobs) job.lost();
      resetWarmState?.();
      hud.stopSonification?.();
    }
    audio.setRendererLost?.(lost);
    if(!lost){unsettle();rewarmSky?.();warmStill?.();stage.request(3)}
  };
  const caps = features(canvas, { context: renderer.getContext() });
  forgetLostObjects(canvas, renderer.getContext());
  const profile = chooseProfile(caps);
  lean = lean || profile.name === 'low';
  const atlasPreload = startAtlasPreload({ lean, filaments:true });
  stage.own(atlasPreload);
  const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = !!(caps.reduceMotion || lessMotion.matches);
  // Desktop browsers without KHR_parallel_shader_compile (Firefox, Safari) link every WebGL program
  // synchronously in the GPU process: streaming the solar/Earth scenes at ft 1-3 s cost 0.1-0.4 s
  // stalls and the hypothesis stages at ft 109 s froze Firefox for ~3.5 s. Those browsers build and
  // link everything the film needs while the Start Gate is up (see bootWarmSerial).
  const serialBootWarm = !caps.parallelCompile && !lean && !caps.touch;

  const lens = stage.pass = new LensPass(renderer, {
    bloom: 0.24, threshold: 0.56, sharpness: 0.20, blurScale: 0.5,
    aperture: 0, shutter: 0, maxBlur: 14, taps: lean ? 6 : 8, vignette: 0.085,
    reducedMotion: reduced
  });
  lens.setSubrect(true);
  // Small GPUs pay for closed branches of the camera shader. Draw with a program of the used features once
  // it has compiled in the background. The full one stays ready for the frame a feature comes on.
  lens.trimFinal = true;
  // Keep the unmodified camera shader for frames with no glare sources. Both
  // materials use the same live exposure, grading, bloom and viewport uniforms.
  const withGlare = lens.final;
  const { vertexShader, fragmentShader, uniforms, defines } = withGlare;
  const withoutGlare = new T.ShaderMaterial({
    name: 'Camera without glare', vertexShader, fragmentShader, uniforms, defines,
    depthTest: false, depthWrite: false
  });
  // The film curve per channel stays as it was. Other curves are ready for comparison: engine.tone.mode = 'hue'.
  const tone = new ToneCurve(lens, { mode: 'channel' }).add(withoutGlare);
  const glare = new LensGlare({ maxLights: 1, lean }).attach(lens);
  // A view at rest settles into the mean of a few frames, each shifted by a fraction of a pixel.
  const still = stage.own(new StillImage(stage));
  shiftWith(lens);
  stage.own({ dispose() {
    shiftWith(null);
    lens.final = withGlare;
    glare.dispose();
    tone.dispose();
    withoutGlare.dispose();
    lens.dispose();
  } });

  const manager = stage.own(new DeviceBudget(caps, {
    width: dimensions.x, height: dimensions.y, targetFps: 30, passBytes: lens.bytes, pressure: true
  }));
  // Keep balanced desktop/laptop pixel ceiling at ~1080p (1.92M px) so integrated HiDPI GPUs
  // (e.g. AMD Radeon at 1280x800@2x) stay locked near 60 fps instead of thrashing at 3.7M px.
  const balancedCap = Math.min(1_920_000, Math.max(profile.maxPixels, manager.limits.maxPixels));
  const pxBudget = computePixelBudget(
    canvas.clientWidth || window.innerWidth || 1280,
    canvas.clientHeight || window.innerHeight || 720,
    window.devicePixelRatio || 1,
    { lean, profileMaxPixels: balancedCap, desktopCeiling: balancedCap, leanCeiling: 1_382_400 }
  );
  stage.maxPixels = pxBudget.maxPixels;
  // The canvas rounds each side to an even size, so it can exceed maxPixels by up to one row and one
  // column (1752x1096 = 1,920,192 px against 1.92M). With the subrect capped at exactly maxPixels the
  // ceiling then shrank to 1750x1094 and every frame paid a full-screen EASU resample for 2 px, which
  // also softened the image. A 1% margin lets the ceiling equal the canvas: pixel-exact output and no
  // upscale pass at scale 1. The adaptive budget still renders smaller views (and upscales) under load.
  stage.setSubrect({ min: lean ? Math.min(profile.minScale, 0.58) : 0.68, max: 1.0, maxPixels: Math.ceil(pxBudget.maxPixels * 1.01), scale: 1.0 });
  stage.resize();
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);

  // Firefox and Safari omit navigator.deviceMemory (null), causing DeviceBudget to default <= 128 MiB.
  // Keep multi-core desktop/laptop browsers at full tier, and size ImageBank well above the combined
  // sky + solar + 14 moons + earthGaia footprint (~240 MiB @ 4K Earth, ~176 MiB @ 2K, ~46 MiB @ 1K).
  const small = lean || (caps.memoryGiB != null ? manager.maxBytes <= 128 * MiB : (caps.touch || (caps.threads ?? 4) <= 4 || caps.maxTexture < 8192));
  const tiny = caps.memoryGiB != null ? manager.maxBytes <= 64 * MiB : (caps.touch && (caps.threads ?? 4) <= 4);
  // Loaded pictures turn into block textures of a quarter of the size where the measured error stays invisible. Nobody
  // waits for that, so it rests from the choice of a place until its arrival, while any scene and its pictures load and
  // link, while the film plays and while a still picture settles. A moving picture leaves little time for it, a view at
  // rest leaves more.
  const quiet = () => performance.now() - opened > 2500 && !travels && !freeGlide && !enteringStar &&
    !(solarPromise && !solar) && !(earthGaiaPromise && !earthGaia) && !(hypPromise && !hypotheses) &&
    !arriving && !bootWarming && !filmPrepBusy && !warmJobs.size && (mode !== 'film' || isPaused);
  const blocks = new BlockEncoder(stage, { budgetMs: () => !quiet() || still.settling ? 0 : stage.continuous ? 3 : 12 });
  stage.own(blocks);
  const images = new ImageBank({ bytes: (tiny ? 160 : small ? 300 : 540) * MiB, stallMs: 20000, blocks, ...imagePolicy(manager, caps) });
  stage.own(images);

  // The scenes read only .r from these linear maps. Keep every texel and mip
  // level at its original precision, without allocating three unused channels.
  // The Earth clouds are stored as sRGB, which WebGL 2 lacks for one channel.
  const singleChannelMaps = new Set(['space/earth-water.webp', 'space/moon-height.webp']);
  async function loadTex(relPath, srgb = true, width = 4096, opts = {}) {
    const url = (relPath.startsWith('/') || relPath.startsWith('./') || relPath.startsWith('http'))
      ? relPath : SITE.mediaRoot + relPath;
    const isGlobe = opts.globe ?? relPath.startsWith('space/');
    const isTiled = opts.tiled ?? relPath.includes('materials/');
    const cap = tiny ? 1024 : small ? 2048 : 4096;
    let w = Math.min(width, cap, renderer.capabilities.maxTextureSize);
    let h = opts.height ? opts.height * w / width : isGlobe ? w / 2 : w;
    const least = Math.min(128, opts.height ?? 128);
    let lease = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        lease = images.acquire(url, {
          width: Math.max(256, Math.round(w)),
          height: Math.max(least, Math.round(h)),
          srgb,
          retainSource:opts.retainSource,
          signal:opts.signal,
          redOnly: !srgb && (opts.redOnly || singleChannelMaps.has(relPath)),
          rgOnly: opts.rgOnly,
          blocks: opts.blocks,
          wrapX: isGlobe || isTiled,
          wrapY: isTiled
        });
        break;
      } catch (err) {
        if (!(err instanceof RangeError) || w <= 256) throw err;
        w = Math.max(256, Math.floor(w / 2));
        h = Math.max(least, Math.floor(h / 2));
      }
    }
    const map = await lease.ready;
    opts.onLease?.(lease);
    if (opts.anisotropy) map.anisotropy = Math.min(opts.anisotropy, maxAniso);
    return map;
  }
  // A scene can already be in view when one of its images arrives. Upload such
  // images one after another, with free frames in between, before they are used.
  let uploads = Promise.resolve(), bootWarming = false, arriving = 0;
  async function loadSceneImage(...request) {
    arriving++;
    try { return await bringSceneImage(...request); } finally { arriving--; }
  }
  async function bringSceneImage(path, srgb, width, opts) {
    const map = await loadTex(path, srgb, width, opts);
    uploads = uploads.then(async () => {
      if (stage.disposed || stage.lost || opts?.signal?.aborted) return;
      if (!await uploadViaBitmap(map).catch(() => false)) {
        // This path does not wait by itself while a title of the opening fades.
        await calm();
        if (stage.disposed || stage.lost || opts?.signal?.aborted) return;
        try { renderer.initTexture(map); } catch { /* The first draw uploads it. */ }
      }
      if (!bootWarming) await new Promise(resolve => setTimeout(resolve, 80));
      stage.request(2);
    });
    await uploads;
    return map;
  }
  // The next engine on this page starts with loaders of its own.
  stage.own({ dispose() {
    setSunMapLoader(null);
    setSunCoronaLoader(null);
    setProximaClimateLoader(null);
  } });
  setSunMapLoader(loadSceneImage, { lean, root: SITE.assetRoot + 'sun/' });
  setSunCoronaLoader(loadSceneImage, { lean, root: SITE.assetRoot + 'sun/', changed: () => {
    if (stage.disposed) return;
    hud.syncStarFilter?.(); // The card names the photograph only while it is shown.
    if (!stage.continuous) stage.request(2);
  } });
  setProximaClimateLoader((path, signal) => twice(async stop => {
    const response = await fetch(SITE.assetRoot + path, { signal: stop });
    if (!response.ok) throw Error('HTTP ' + response.status);
    return response.arrayBuffer();
  })(signal), {
    lean, still: () => reduced,
    frame: () => { if (!stage.disposed && !stage.continuous) stage.request(2); },
    changed: () => {
      if (stage.disposed) return;
      hud.syncProximaCard?.(); // The card names a climate only while the planet shows it.
      if (!stage.continuous) stage.request(2);
    }
  });

  hud.setProgress(24, 'Loading Milky Way skybox...');
  // Warm both display variants here, including on synchronous WebGL drivers.
  const screenQuad = new T.PlaneGeometry(2, 2).deleteAttribute('normal');
  let skyLease = null;
  // They link in the background while the cosmic scene is built on the main thread. Nothing draws before
  // opticsReady is awaited below.
  const opticsReady = Promise.all([
    lens.warmup(stage),
    compileForTarget(renderer, new T.Mesh(screenQuad, withoutGlare), camera, undefined, null)
  ]).finally(() => screenQuad.dispose());
  opticsReady.catch(() => {}); // An early failure is reported by the await below.
  // The sky cube replaces this panorama soon, so blocks would be wasted work.
  const skyMap = await loadTex('space/galaxy-2k.webp', true, 2048, { anisotropy: maxAniso, blocks: false, onLease: lease => { skyLease = lease; } });
  // Fix Three.js SphereGeometry BackSide longitude mirroring so l=+90 (Cygnus) sits on +Z (left of GC -X)
  skyMap.wrapS = T.RepeatWrapping;
  skyMap.repeat.set(-1, 1);
  skyMap.offset.set(1, 0);
  const fallbackPano = new Panorama(skyMap, { pitch: 0, yaw: Math.PI, roll: 0 });
  // Exact J2000 Galactic -> Ecliptic rotation (tilt = 60.19 deg) applied in Solar System & Earth/Gaia scenes
  const GAL_TO_ECLIPTIC_QUAT = new T.Quaternion(-0.334191, 0.576906, 0.37382, 0.64479).normalize();
  const _earthSkyFrame = new T.Quaternion();
  let skyCubeTex = null;
  let resolveSkyReady = null;
  let cosmicRef = null;
  const skyReady = (!small && renderer.capabilities.maxTextureSize >= 2048)
    ? new Promise(r => { resolveSkyReady = r; })
    : Promise.resolve();
  // Salt keeps the source available for context restoration. Temporary
  // decoded faces are shared and closed on success or failure.
  // Large pictures reach the graphics card in one go, so not while a title fades. Decoding them takes no notice of it.
  const uploadViaBitmap = tex => uploadViaImageBitmap(stage, tex, { before: calm });
  let skyPrep = null;
  let skyWarmed = false;
  const warmSkyCubemap = async () => {
    // Without the bitmap the pictures go up here, also not while a title fades.
    if (!skyWarmed && !skyPrep) await calm();
    if (skyWarmed || stage.disposed || stage.lost || !skyCubeTex) return;
    if (skyPrep) { skyPrep.then(warmSkyCubemap); return; } // bitmap decode in flight: never fall back to a sync <img> upload
    skyWarmed = true;
    try { renderer.initTexture(skyCubeTex); } catch { /* ignore */ }
    try {
      const targetScene = stage.scene || cosmicRef;
      if (renderer.compileAsync && sky?.root && targetScene) {
        void compileChunkForcedVisible(sky.root, targetScene, passTarget(stage));
      }
    } catch { /* ignore */ }
    stage.request(2);
  };
  rewarmSky=()=>{
    skyWarmed=false;
    // Allow renderer restoration and replacement of its WebGL properties
    // to finish before warming the original cube images again.
    queueMicrotask(warmSkyCubemap);
  };
  const sky = createCubemapSky({
    fallback: fallbackPano,
    path: `${SITE.assetRoot}sky/`,
    gainScale: 1.52,
    enabled: !small && renderer.capabilities.maxTextureSize >= 2048,
    renderOrder: -480,
    name: 'Milky Way 8K Cubemap',
    blocks,
    onUpgrade: (cube) => {
      skyCubeTex = cube || null;
      if (skyCubeTex) {
        fallbackPano.dispose();
        skyLease?.release();
        skyLease = null;
      }
      // Six faces of 2048 pixels would decode on the main thread for almost half a second.
      const p = uploadViaImageBitmap(stage, skyCubeTex, { before: calm, refetch: true }).catch(() => false).finally(() => { if (skyPrep === p) skyPrep = null; });
      skyPrep = p;
      p.then(() => {
        resolveSkyReady?.();
        if (typeof requestIdleCallback === 'function') requestIdleCallback(warmSkyCubemap, { timeout: 600 });
        else setTimeout(warmSkyCubemap, 40);
      });
    }
  });
  stage.own(sky);

  hud.setProgress(52, 'Building the cosmic web and the star map...');
  // The map of a neighbour galaxy that arrives late goes to the graphics card in a quiet frame of its own.
  let atlasUploads = Promise.resolve();
  const prepareAtlas = texture => atlasUploads = atlasUploads.then(async () => {
    await calm();
    await nextFrame();
    if (stage.disposed || stage.lost) return;
    try { renderer.initTexture(texture); } catch { /* the first draw tries again */ }
  });
  // First for all four, then for each map that arrives or fails.
  const describeGalaxies = ({ measured, waiting }, id) => {
    describeNeighbours(SOLAR_INFO, measured, lean, waiting);
    if (id) hud.renewNeighbour?.(id);
  };
  const cosmic = await createCosmicScene({ lean, cases, atlasPreload, prepareAtlas, neighboursChanged: describeGalaxies,
    invalidate:()=>{if(!stage.disposed&&!stage.continuous)stage.request(2)},
    reducedMotion:()=>!!caps.reduceMotion||lessMotion.matches,
    maxTextureSize:renderer.capabilities.maxTextureSize, deferCatalog: !!manifest?.hasReleaseCatalog });
  cosmicRef = cosmic.scene;
  stage.own(cosmic);
  await opticsReady;

  const allStars = [...cases, ...shortlist];
  cosmic.setWalkableStars?.(allStars,filmRows(narration,allStars));
  if (manifest?.hasReleaseCatalog) {
    await cosmic.tryLoadRealCatalog(true);
    hud.showDataState?.(cosmic.catalog?.mode === 'preview');
  }

  // Documentary narration edition: 'story' (default, accessible, 3 Act VI stars) vs 'deep' (verbatim pk1895, 4 Act VI stars)
  let docEdition = initialEdition === 'deep' && FEATURES.deepDive ? 'deep' : 'story';
  const getActiveCues = () => (docEdition === 'story' && Array.isArray(narration.cuesStory) && narration.cuesStory.length)
    ? narration.cuesStory
    : narration.cues;
  hud.setDocEdition?.(docEdition);

  // Dynamic Act 6 guided showcase windows: Deep Dive keeps untouched pk1895 act_vi_order = 1..4;
  const act6Ordered = cases.filter(c => c.act_vi_order != null).sort((a, b) => a.act_vi_order - b.act_vi_order);
  const act6Picks = act6Ordered.length ? act6Ordered.slice(0, 4) : cases.slice(0, 4);
  const ACT6_BOUNDS_DEEP = [[194.0, 207.4], [207.4, 218.8], [218.8, 230.4], [230.4, 242.0]];
  const ACT6_PREF_MODELS = ['ringed-companion', 'dust-disk', 'dust-cloud', 'plateau-eclipse'];
  const ACT6_MORPH_AT_DEEP = [0.46, 0.46, 0.78, 0.48];
  const act6UsedModels = new Set();
  const ACT6_CASES_DEEP = act6Picks.map((cs, i) => {
    const [s0, s1] = ACT6_BOUNDS_DEEP[i] || [194, 242];
    const tf = Number.isFinite(cs.t_first_marked) ? cs.t_first_marked - 90 : null;
    const tl = Number.isFinite(cs.t_last_marked) ? cs.t_last_marked + 90 : null;
    const cModels = Array.isArray(cs.competing_models) ? cs.competing_models.map(m => m.id).filter(id => id && id !== 'artefact-epsl') : [];
    const pref = ACT6_PREF_MODELS[i];
    const chosen = (pref && cModels.includes(pref) && !act6UsedModels.has(pref))
      ? pref
      : (cModels.find(id => !act6UsedModels.has(id)) || cModels[0] || null);
    if (chosen) act6UsedModels.add(chosen);
    return {
      id: cs.id,
      start: s0,
      end: s1,
      tStart: tf != null ? Math.max(1660, tf) : 1750,
      tEnd: tl != null ? Math.min(3675, tl) : 3620,
      morphModel: chosen,
      morphAt: ACT6_MORPH_AT_DEEP[i] ?? 0.48
    };
  });
  const getAct6Cases = () => ACT6_CASES_DEEP;
  // The interface only needs drawn frames to rehearse. It can do so while the scenes are built.
  const interfaceReady = Promise.resolve(hud.rehearseUi?.(getCaseById(getAct6Cases()[0]?.id),
    async () => { await calm(); await nextFrame(); })).catch(() => {});
  // Resolved in the last step of this function. Before that the page has no engine to start the film with.
  let built;
  const engineBuilt = new Promise(done => { built = done; });

  // Lazy background-streamed scene modules (loaded strictly sequentially while user watches Start Gate / Act 1!)
  let solar = null, solarPromise = null, solarWarmed = false;
  let earthGaia = null, earthGaiaPromise = null, earthGaiaWarmed = false;
  let hypotheses = null, hypPromise = null;
  let filmTimeScaleSmooth = 1.0;
  let act1SyncOffset = 0.0;
  let solarSyncOffset = 0.0;
  let lastSolarU = 0.0;
  let lastSolarJourney = null;
  const hasOuterFlight = () => false;
  const usesSolar = t => docEdition !== 'story' && t >= 28 && t < 44;
  const storyFilm = createStoryFilm(narration);
  audio.storyMusic = narration.music;
  audio.voiceLevels = Object.fromEntries([...narration.cuesStory, ...(narration.handover ? [narration.handover] : []), ...Object.values(narration.caseCues || {})].map(cue => [cue.audio.replace('.mp3', ''), cue.lufs]));
  const storyStars = filmRows(narration, allStars).map(row => allStars.find(s => s.source_id === row.source_id));

  const virgo=CLUSTER_POSITIONS.VIRGO;
  // The film follows its original scale track. Interactive telemetry uses
  // surveyDistance only for a survey view and the local scale elsewhere.
  function filmDistance(dUnits, px, py, pz) {
    const dM31 = Math.hypot(px - 24.984, py + 18.677, pz - 40.420);
    const dM33 = Math.hypot(px - 32.699, py + 28.390, pz - 33.768);
    const dLoc = Math.min(dM31, dM33 + 4);
    const rampStart = 58 + smooth(26, 14, dLoc) * 20;
    const compressed = dUnits > rampStart;
    if (dUnits > 560) return { text: '~46.5+ Gly', compressed: true, rampStart, nearLocalSpiral: dLoc < 20 };
    if (compressed) {
      const startGly = (rampStart * GALAXY_RADIUS_LY) / 1e9;
      const virgoR = Math.max(rampStart + 2, 60);
      const gly = dUnits <= virgoR
        ? startGly * Math.pow(0.054 / startGly, clamp((dUnits - rampStart) / Math.max(1, virgoR - rampStart), 0, 1))
        : 0.054 * Math.pow(46.5 / 0.054, clamp((dUnits - 60) / 500, 0, 1));
      const text = gly >= 1
        ? `~${gly.toFixed(gly >= 10 ? 0 : 1)} Gly`
        : gly >= 0.01 ? `~${Math.round(gly * 1000)} Mly` : `~${(gly * 1000).toFixed(2)} Mly`;
      return { text, compressed: true, rampStart, nearLocalSpiral: dLoc < 20 };
    }
    const ly = dUnits * GALAXY_RADIUS_LY;
    const text = ly >= 1e6 ? `${(ly / 1e6).toFixed(2)} Mly` : `${Math.round(ly / 1000)} kly`;
    return { text, compressed: false, rampStart, nearLocalSpiral: dLoc < 20 };
  }

  // Temporarily force hidden objects visible ONLY across the synchronous compileForTarget kick so
  // Three.js actually compiles shaders for distantEarth, belt, europeOverlay, patchMesh, L2 lines, etc.
  function compileChunkForcedVisible(chunk, sceneObj, rt) {
    if(stage.lost||stage.disposed)return;
    const saved = [];
    const force = (o) => {
      saved.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    };
    for (let p = chunk.parent; p && p !== sceneObj; p = p.parent) force(p);
    chunk.traverse(o => {
      if (o.name === 'NASA spacecraft geek landmarks (lazy)') return;
      force(o);
    });
    let job = null;
    try {
      job = compileForTarget(renderer, chunk, camera, sceneObj, rt);
    } catch {
      job = null;
    } finally {
      for (let i = saved.length - 1; i >= 0; i--) {
        saved[i][0].visible = saved[i][1];
        saved[i][0].frustumCulled = saved[i][2];
      }
    }
    return job;
  }

  // compileAsync links programs but never draws. The first real draw of an object still uploads its
  // vertex buffers, resolves uniform locations and lets ANGLE build the draw-time shader variant for the
  // actual vertex and render target layout; Firefox runs all of that synchronously in its GPU process.
  // The 169k-point galaxy star field stalled the film at ft 6.9 s (Firefox 100-166 ms, Chrome one
  // dropped frame). Drawing a chunk once, forced visible, into a single pixel of the pass target moves
  // that work off the film without touching a visible pixel (the next frame clears the target).
  function drawRehearsal(chunk, sceneObj, rt) {
    if (!renderer || !chunk || !sceneObj || !rt?.isWebGLRenderTarget) return false;
    const saved = [];
    const force = (o) => {
      saved.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    };
    for (let p = chunk.parent; p && p !== sceneObj; p = p.parent) force(p);
    chunk.traverse(o => {
      if (o === sceneObj || o.name === 'NASA spacecraft geek landmarks (lazy)') return;
      force(o);
    });
    const old = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const mip = renderer.getActiveMipmapLevel();
    const vp = rt.viewport.clone();
    const sc = rt.scissor.clone();
    const scTest = rt.scissorTest;
    const autoClear = renderer.autoClear;
    try {
      rt.viewport.set(0, 0, 1, 1);
      rt.scissor.set(0, 0, 1, 1);
      rt.scissorTest = true;
      renderer.autoClear = false;
      renderer.setRenderTarget(rt);
      renderer.render(sceneObj, camera);
      return true;
    } catch {
      return false;
    } finally {
      rt.viewport.copy(vp);
      rt.scissor.copy(sc);
      rt.scissorTest = scTest;
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(old, face, mip);
      for (let i = saved.length - 1; i >= 0; i--) {
        saved[i][0].visible = saved[i][1];
        saved[i][0].frustumCulled = saved[i][2];
      }
    }
  }

  // Uploads a model's vertex and index buffers over several frames: each frame draws one slice of its
  // meshes into one pixel. Camera layer 31 holds only that slice plus every light, so the light state and
  // therefore the linked programs stay the same as in a real frame. One spacecraft with 176 meshes
  // uploaded in a single draw cost one 35-54 ms frame in Solar Free Flight.
  const REHEARSAL_LAYER = 31;
  function geometryBytes(g) {
    let n = g.index?.array?.byteLength || 0;
    const seen = new Set();
    for (const a of Object.values(g.attributes || {})) {
      const arr = a.isInterleavedBufferAttribute ? a.data?.array : a.array;
      if (arr && !seen.has(arr)) { seen.add(arr); n += arr.byteLength; }
    }
    return n;
  }
  function drawSlice(chunk, slice, sceneObj, rt) {
    if (!renderer || !camera || !sceneObj || !rt?.isWebGLRenderTarget) return;
    const saved = [];
    const camMask = camera.layers.mask;
    const old = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const mip = renderer.getActiveMipmapLevel();
    const vp = rt.viewport.clone();
    const sc = rt.scissor.clone();
    const scTest = rt.scissorTest;
    const autoClear = renderer.autoClear;
    try {
      const keep = (o) => saved.push([o, o.visible, o.frustumCulled, o.layers.mask]);
      for (let p = chunk.parent; p && p !== sceneObj; p = p.parent) { keep(p); p.visible = true; }
      chunk.traverse(o => { keep(o); o.visible = true; });
      for (const m of slice) { m.frustumCulled = false; m.layers.enable(REHEARSAL_LAYER); }
      sceneObj.traverse(o => { if (o.isLight) { keep(o); o.layers.enable(REHEARSAL_LAYER); } });
      camera.layers.set(REHEARSAL_LAYER);
      rt.viewport.set(0, 0, 1, 1);
      rt.scissor.set(0, 0, 1, 1);
      rt.scissorTest = true;
      renderer.autoClear = false;
      renderer.setRenderTarget(rt);
      renderer.render(sceneObj, camera);
    } catch { /* a missed slice uploads on its first visible frame instead */ } finally {
      camera.layers.mask = camMask;
      rt.viewport.copy(vp);
      rt.scissor.copy(sc);
      rt.scissorTest = scTest;
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(old, face, mip);
      for (let i = saved.length - 1; i >= 0; i--) {
        const [o, vis, fc, mask] = saved[i];
        o.visible = vis; o.frustumCulled = fc; o.layers.mask = mask;
      }
    }
  }
  async function drawRehearsalSliced(chunk, sceneObj, maxBytes = 1 << 20, maxMeshes = 16) {
    const meshes = [];
    // An object on no layer is never seen, such as a cloud of points that point-triangles draws in its place.
    chunk.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints) && o.geometry && o.layers.mask) meshes.push(o); });
    let i = 0;
    while (i < meshes.length) {
      if (stage.disposed) return;
      const slice = [];
      let bytes = 0;
      while (i < meshes.length && slice.length < maxMeshes && (slice.length === 0 || bytes < maxBytes)) {
        const m = meshes[i++];
        slice.push(m);
        bytes += geometryBytes(m.geometry);
      }
      await calm();
      if (stage.disposed) return;
      drawSlice(chunk, slice, sceneObj, passTarget(stage));
      await nextFrame();
    }
  }

  // Sleep until a real frame can use the context. A restore event alone
  // does not guarantee a live renderer or a visible canvas.
  const waitingWarmups = new Set();
  let unwatchWarmups = null, pageAway = false;
  function canWarm() {
    if (pageAway || stage.lost || stage.hidden || stage.outside || stage.paused || stage.holds) return false;
    if (typeof renderer.getContext !== 'function') return true;
    try {
      const gl = renderer.getContext();
      return !!gl && !gl.isContextLost?.();
    } catch { return false; }
  }
  function waitForWarmFrame(work) {
    waitingWarmups.add(work);
    unwatchWarmups ??= stage.use(resumeWarmups);
  }
  // The next frame that can use the graphics card, or now if that is possible.
  const nextWarmFrame = () => new Promise(done => waitForWarmFrame({ resume: done, drop: done }));
  const warmFrame = async () => { if (!stage.disposed && !canWarm()) await nextWarmFrame(); };
  function resumeWarmups() {
    if (!canWarm()) return;
    unwatchWarmups?.();
    unwatchWarmups = null;
    for (const work of waitingWarmups) work.resume();
    waitingWarmups.clear();
  }
  stage.own({ dispose() {
    unwatchWarmups?.();
    unwatchWarmups = null;
    for (const work of waitingWarmups) work.drop?.();
    waitingWarmups.clear();
    for (const job of warmJobs) job.stop();
  } });

  // Upload all textures on a newly built scene 1-per-tick and compile EVERY shader (including initially
  // hidden subtrees) 1 chunk per tick against LensPass's HDR target - on ALL GPUs including lean mode!
  function warmSceneTexturesAndShaders(sceneObj, label, isActiveFn) {
    if (stage.disposed || !sceneObj || !renderer) return Promise.resolve();
    const seen = new Set();
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'emissiveMap', 'alphaMap', 'envMap'];
    const chunks = [];
    for (const child of sceneObj.children) {
      if (!child || child.isLight) continue;
      let hasRenderable = false;
      child.traverse(obj => {
        if (obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite) hasRenderable = true;
        const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        for (const m of mats) {
          if (!m) continue;
          for (const k of texKeys) {
            const t = m[k];
            if (t?.isTexture && !seen.has(t)) seen.add(t);
          }
          if (m.uniforms) {
            for (const u of Object.values(m.uniforms)) {
              const v = u?.value;
              if (v?.isTexture && !seen.has(v)) seen.add(v);
            }
          }
        }
      });
      if (hasRenderable) chunks.push(child);
    }
    if (sceneObj.environment?.isTexture && !seen.has(sceneObj.environment)) seen.add(sceneObj.environment);
    const textures = [...seen];
    const stepMs = lean ? 80 : (!caps.parallelCompile ? 90 : 80);
    // Burst (no pauses) while the Start Gate prepares the film, also for a pump that started earlier.
    const gap = (ms) => (bootWarming ? 0 : ms);
    // Behind the start screen no moving picture has to be protected. Start one chunk per tick without waiting for
    // the one before, so that the links overlap on the driver's own threads. Elsewhere they stay one by one.
    const overlap = () => bootWarming && !!caps.parallelCompile;
    const links = [];
    return new Promise(resolve => {
      let tIdx = 0, cIdx = 0, timer = null, epoch = 0;
      function cancel() {
        epoch++;
        if (timer !== null) clearTimeout(timer);
        timer = null;
      }
      const work = {
        stop() { cancel(); warmJobs.delete(work); resolve(); },
        resume() {
          const token = epoch;
          queueMicrotask(() => { if (token === epoch) pump(); });
        },
        lost() {
          // A lost context also invalidates the work already completed.
          cancel();
          tIdx = cIdx = links.length = 0;
          waitForWarmFrame(work);
        }
      };
      function blocked() {
        if (stage.disposed || isActiveFn?.()) { work.stop(); return true; }
        if (canWarm()) return false;
        waitForWarmFrame(work);
        return true;
      }
      function pump() {
        timer = null;
        if (blocked()) return;
        const token = epoch;
        if (cIdx < chunks.length && renderer.compileAsync && overlap()) {
          const job = compileChunkForcedVisible(chunks[cIdx++], sceneObj, passTarget(stage));
          if (typeof job?.then === 'function') links.push(job.then(() => {}, () => {}));
          timer = setTimeout(pump, 0);
          return;
        }
        if (tIdx < textures.length) {
          // <img> textures decode off-thread first; bitmaps/data/canvas textures keep the direct upload
          const t = textures[tIdx++];
          uploadViaBitmap(t).catch(() => false).then(async ok => {
            // The direct upload also waits while a title fades.
            if (!ok && token === epoch && canWarm()) await calm();
            if (token !== epoch) return;
            if (blocked()) { if (!ok) tIdx--; return; }
            if (!ok) {
              const props = renderer.properties?.get?.(t);
              if (!props || props.__version !== t.version) {
                try { renderer.initTexture(t); } catch { /* ignore */ }
              }
            }
            timer = setTimeout(pump, gap(stepMs));
          });
          return;
        }
        if (cIdx < chunks.length && renderer.compileAsync) {
          const chunk = chunks[cIdx++];
          function afterCompile() {
            if (token === epoch && !blocked()) timer = setTimeout(pump, gap(stepMs + 8));
          }
          const job = compileChunkForcedVisible(chunk, sceneObj, passTarget(stage));
          if (job && typeof job.then === 'function') {
            job.then(afterCompile, afterCompile);
          } else afterCompile();
          return;
        }
        if (links.length) {
          Promise.all(links.splice(0)).then(() => { if (token === epoch) pump(); });
          return;
        }
        work.stop();
      }
      warmJobs.add(work);
      if (!blocked()) timer = setTimeout(pump, gap(label === 'solar' ? 80 : 120));
    });
  }

  // A spacecraft model that arrives in a scene is readied before its first visible frame:
  // textures uploaded, programs linked, then its buffers drawn into a single pixel in slices
  // (drawRehearsalSliced). Models arrive together, so they are readied one after another: the per-frame
  // budget then holds for all of them, not per model.
  let modelQueue = Promise.resolve();
  function prepareSceneModel(obj, sceneObj) {
    const job = modelQueue.then(() => prepareSceneModelNow(obj, sceneObj));
    modelQueue = job.catch(() => {}).then(() => { if (!stage.disposed) stage.request(2); }); // Also for a view at rest.
    return job;
  }
  async function prepareSceneModelNow(obj, sceneObj) {
    if (stage.disposed || !renderer || !obj || !sceneObj) return;
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
    const textures = new Set();
    obj.traverse(o => {
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) for (const k of texKeys) if (m?.[k]?.isTexture) textures.add(m[k]);
    });
    for (const t of textures) {
      if (stage.disposed || stage.lost) return;
      const ok = await uploadViaBitmap(t).catch(() => false);
      if(stage.lost||stage.disposed)return;
      if (!ok) {
        // This path does not wait by itself while a title of the opening fades.
        await calm();
        if (stage.disposed || stage.lost) return;
        const props = renderer.properties?.get?.(t);
        if (!props || props.__version !== t.version) {
          try { renderer.initTexture(t); } catch { /* ignore */ }
          // GLTFLoader delivers ImageBitmaps (not <img>), so the bitmap path above declines them; one
          // synchronous upload per frame keeps a model's texture set from landing in a single frame.
          await nextFrame();
        }
      }
    }
    if (stage.disposed || stage.lost || !renderer.compileAsync) return;
    const rt = passTarget(stage);
    const job = compileChunkForcedVisible(obj, sceneObj, rt);
    if (job && typeof job.then === 'function') await job.catch(() => {});
    if (!stage.disposed&&!stage.lost) await drawRehearsalSliced(obj, sceneObj);
  }

  let solarFails = 0, solarRetryAt = 0;
  let endBoot = () => {};
  stage.own({ dispose() { endBoot(); } });
  // The visitor has left the start screen: the film runs, or another part of the app is open. The class of the screen
  // does not tell, because it can appear after the preparation has begun.
  const leftStart = () => mode !== 'film' || !isPaused || time > 0;
  let solarWarmP = null, earthGaiaWarmP = null;
  let hypSerialWarmed = false;
  // The stages the film does not show wait for the preparation of the film, and for the film itself.
  const hypRestBlockedByFilm = () => filmPrepBusy > 0 || mode === 'film' && !isPaused && (hypSerialWarmed || time < 108);
  function resumeHypRest() {
    if (!hypRestWaiting || !hypRestWarm || hypRestBlockedByFilm() || activeSceneKey === 'hypotheses') return;
    hypRestWaiting = false;
    hypRestWarm();
  }
  let earthGaiaFails = 0, earthGaiaRetryAt = 0;
  let hypFails = 0, hypRetryAt = 0;
  // The film and the preparation at rest give up after three failures. A deliberate visit or jump always asks again.
  const MAX_SCENE_FAILS = 3;
  const missed = () => hud.flashScreenshot?.('', 'This place has not loaded. Choose it again to retry.');

  function warmSolar(repeat = false) {
    solarWarmed = false;
    solarWarmP = warmSceneTexturesAndShaders(solar.scene, 'solar',
      () => activeSceneKey === 'solar' || (repeat && !atStartGate()))
      .then(() => { solarWarmed = true; warmAtRest(); });
    return solarWarmP;
  }
  // Both planet scenes are complete with stand-ins as soon as they are built, and
  // that is all that anything here ever waits for: the preparation behind the
  // opening screen, the film, a jump on its timeline and a visit. Every image and
  // model takes its place when it arrives, already uploaded by loadSceneImage and
  // prepareSceneModel, so a late one costs the running film no long frame.
  function ensureSolar(visit = false) {
    if (solar) return Promise.resolve(solar);
    if (visit) solarFails = solarRetryAt = 0;
    if (!solarPromise) {
      if (solarFails >= MAX_SCENE_FAILS || performance.now() < solarRetryAt) return Promise.resolve(null);
      solarPromise = import('./scene-solar.js')
        .then(m => m.createSolarScene({ lean, small, lens, renderer, load: loadSceneImage, maxAniso, prepareModel: prepareSceneModel, redraw: () => stage.request(2) }))
        .then(s => {
          solar = s;
          solarFails = 0;
          stage.own(s);
          void warmSolar();
          return s;
        })
        .catch(e => {
          solarPromise = null;
          if (stage.disposed) return null;
          solarFails++;
          solarRetryAt = performance.now() + 2500 * solarFails;
          warmAtRest();
          console.error(`Solar scene failed (attempt ${solarFails}/${MAX_SCENE_FAILS}):`, e);
          return null;
        });
    }
    return solarPromise;
  }
  let ztfPreloaded = false;
  function warmEarth(repeat = false) {
    earthGaiaWarmed = false;
    earthGaiaWarmP = warmSceneTexturesAndShaders(earthGaia.scene, 'earthGaia',
      () => activeSceneKey === 'earthGaia' || (repeat && !atStartGate()))
      .then(() => { earthGaiaWarmed = true; warmAtRest(); });
    return earthGaiaWarmP;
  }
  function ensureEarthGaia(visit = false) {
    if (earthGaia) return Promise.resolve(earthGaia);
    if (visit) earthGaiaFails = earthGaiaRetryAt = 0;
    if (!earthGaiaPromise) {
      if (earthGaiaFails >= MAX_SCENE_FAILS || performance.now() < earthGaiaRetryAt) return Promise.resolve(null);
      earthGaiaPromise = import('./scene-earth-gaia.js')
        .then(m => m.createEarthGaiaScene({ lean, load: loadSceneImage, maxAniso, renderer }))
        .then(s => {
          earthGaia = s;
          earthGaiaFails = 0;
          // What each body shows, for the caption of a saved picture.
          const say = (object, shows) => { object.userData.shows = shows; };
          // The renderer never leaves out the beams of Gaia. Without still they count as near it.
          const globe = s.scene.getObjectByName('Globe');
          say(globe, () => ({ radius: 1, ...earthLayer(globe.material.uniforms.loaded.value.z > 0, s.getImageState('earth') === 'ready', globe.material.uniforms.cloudGap?.value.w > .5) }));
          say(s.scene.getObjectByName('Moon'), () => ({ radius: s.bodies[1].r, ...bodyLayer('moon', s.getImageState('moon') === 'ready') }));
          say(s.gaiaGroup, () => ({ radius: s.bodies[2].r, open: true, ...bodyLayer('gaia') }));
          say(s.departureMars, () => ({ radius: s.departureMars.scale.x, ...bodyLayer('mars', solar?.getImageState('mars') === 'ready') }));
          stage.own(s);
          void warmEarth();
          return s;
        })
        .catch(e => {
          earthGaiaPromise = null;
          if (stage.disposed) return null;
          earthGaiaFails++;
          earthGaiaRetryAt = performance.now() + 2500 * earthGaiaFails;
          warmAtRest();
          console.error(`Earth/Gaia scene failed (attempt ${earthGaiaFails}/${MAX_SCENE_FAILS}):`, e);
          return null;
        });
    }
    return earthGaiaPromise;
  }
  // Background link of every hypothesis stage, film stages first (parallel-compile path only); see
  // hypRestBlockedByFilm for when it may run during the film.
  let hypRestWarm = null, cancelHypWarm = null;
  let hypRestWaiting = false;
  const prewarmer = createStagePrewarmer(stage, {
    pauseMs: 80,
    compileFn: (r, obj, c, sc, rt) => compileChunkForcedVisible(obj, sc, rt)
  });
  // A prewarmer reports done after its first complete run, so the film-stage subset gets its own.
  const filmStagePrewarmer = createStagePrewarmer(stage, {
    pauseMs: 80,
    compileFn: (r, obj, c, sc, rt) => compileChunkForcedVisible(obj, sc, rt)
  });
  let hypTexList = [];
  let filmPrep = null;
  let filmPrepBusy = 0;
  let filmPrepPct = 0;
  const setFilmPrepPct = (pct, msg) => { filmPrepPct = pct; hud.setStartPrep?.(pct, msg); };
  // Hypothesis stages the film shows in Act 6 (the parallax stage plus each film case and its morph model).
  function hypFilmKeys(h) {
    const keys = new Set(['parallax']);
    if (docEdition === 'story') {
      for (const stageType of ['single-dip', ...storyFilm.models]) keys.add(h.stageKeyFor?.({ stageType }));
      return keys;
    }
    for (const slot of getAct6Cases()) {
      const cs = getCaseById(slot.id);
      if (cs) keys.add(h.stageKeyFor?.(cs));
      if (slot.morphModel) keys.add(h.stageKeyFor?.({ stageType: slot.morphModel }));
    }
    return keys;
  }
  // Link the Act 6 stages the current edition shows (plus the parallax field) with zero pauses.
  async function warmHypFilmStages(h) {
    const epoch = warmEpoch, atStart = !leftStart();
    // Work that began behind the start screen ends with it.
    const blocked = () => atStart && leftStart() || filmBlocked(epoch);
    if (!h || !renderer?.compileAsync || !h.getPrewarmItems || blocked()) return;
    // Uploads and first draws keep the graphics process busy, which also moves the opening. They wait while a title
    // fades. Building a scene and linking its shaders do not hold the opening up.
    for (const t of hypTexList) {
      const props = renderer.properties?.get?.(t);
      if (props && props.__version === t.version) continue;
      await calm();
      if (blocked()) return;
      try { renderer.initTexture(t); } catch { /* ignore */ }
    }
    const keys = hypFilmKeys(h);
    const burstPrewarmer = createStagePrewarmer(stage, {
      pauseMs: 0,
      compileFn: (r, obj, c, sc, rt) => compileChunkForcedVisible(obj, sc, rt)
    });
    const items = h.getPrewarmItems().filter(it => keys.has(it.key));
    // Behind the start screen all links begin at once. The run below then only waits for what is left of them.
    if (bootWarming && caps.parallelCompile) for (const { object } of items) {
      if (blocked()) return;
      if (object) void Promise.resolve(compileChunkForcedVisible(object, h.scene, passTarget(stage))).catch(() => {});
      await new Promise(r => setTimeout(r, 0));
    }
    const linked = await burstPrewarmer.run(items, { camera, scene:h.scene, shouldYield:blocked });
    if (!linked || blocked()) return;
    // Act 6 opened its first case with a 42 ms draw plus 50-66 ms frames in Firefox (first-use uniform
    // lookups and draw-time variants). Draw each film stage once while the Start Gate is still up.
    const rt = passTarget(stage);
    for (const it of items) {
      // Only behind the Start Gate (boot prep or an edition switch there), never during playback.
      if (!atStart) break;
      await calm();
      if (blocked()) return;
      if (it.object) drawRehearsal(it.object, h.scene, rt);
      await nextFrame();
    }
    if (!blocked()) hypSerialWarmed = true;
  }
  // Without a finished preparation at the start screen the film stages link later, while the film is not playing.
  function warmHypLater(h) {
    prewarmer.schedule(() => {
      if (mode !== 'film' && !stage.disposed && !hypSerialWarmed) void warmHypFilmStages(h);
    }, { delayMs: 1500, idleTimeoutMs: 2000 });
  }
  // One synchronous LINK_STATUS query on the newest program waits until the GPU process has linked
  // everything queued before it, so the film never meets a half-linked program.
  function waitForLinks() {
    if (stage.disposed || !canWarm()) return;
    const progs = renderer.info?.programs;
    const last = progs && progs[progs.length - 1];
    if (last?.program) {
      const gl = renderer.getContext();
      gl.getProgramParameter(last.program, gl.LINK_STATUS);
    }
  }
  // The galaxies of the survey load beside the scenes of the film. Their programs link in the background as soon as they are
  // there, even if the film already runs. Linked with their first picture they would stop it: 200 ms at 28 s on a first visit.
  let galaxiesReady = null, galaxiesThere = false;
  const readyGalaxies = () => galaxiesReady ??= linkGalaxies().catch(() => false);
  async function linkGalaxies() {
    const group = await cosmic.loadSurvey();
    // The prewarmer lets go of links that never end after a lost context.
    const links = createStagePrewarmer(stage, {
      pauseMs: 0,
      compileFn: (r, obj, c, sc, rt) => compileChunkForcedVisible(obj, sc, rt)
    });
    while (cosmic.realGalaxiesInfo.loaded && !stage.disposed) {
      await calm();
      // A page in the background and a lost graphics context only delay the links.
      await warmFrame();
      // Without background links the page stands still meanwhile. Only the start screen hides that.
      if (!renderer.compileAsync || !caps.parallelCompile && leftStart()) break;
      if (await links.run([{ key: 'galaxies', object: group }], { camera, scene: cosmic.scene })) return galaxiesThere = true;
    }
    return false;
  }
  // While the Start Gate is up, quietly preload and link the scenes + first narration clip on all
  // non-lean desktop browsers so pressing Story or Explore starts immediately with zero stutter.
  // A visitor may go to Explore before it ends. The app then has its sound and its picture quality at once, and the
  // rest of the preparation goes on in small steps.
  async function bootWarmSerial() {
    if (leftStart()) return;
    bootWarming = true;
    const wasAdaptive = stage.adaptive;
    const keepScale = stage.budget?.scale ?? 1;
    stage.adaptive = false;
    const left = new Promise(done => {
      endBoot = () => {
        if (!bootWarming) return;
        bootWarming = false;
        if (wasAdaptive && !stage.disposed) stage.quality(keepScale, true);
        done();
      };
    });
    const until = job => Promise.race([job, left]);
    try {
      setFilmPrepPct(8, 'Preparing scenes...');
      // Kick off CMB texture, first Story MP3, and opening piano stem cache fetch while scenes warm.
      void cosmic.preloadCmb?.();
      // The start waits for none of them: each has a stand-in or simply streams.
      void fetch(SITE.audioRoot + narration.cuesStory[0].audio).then(r => r.arrayBuffer()).catch(() => null);
      if (docEdition === 'story') void readyGalaxies();
      void Promise.resolve(audio.prepareScore?.() ?? fetch(`${SITE.audioRoot}score-wonder.mp3`).then(r => r.arrayBuffer())).catch(() => null);
      // The scenes are built one after the other, because each one is a long task. Where the browser links in the
      // background, their textures and shaders overlap, and the last step waits for all of them.
      const overlap = !!caps.parallelCompile;
      // The Story opens at a star, so the scene of the stars comes first.
      const h = await until(ensureHypotheses());
      if (!bootWarming) return;
      setFilmPrepPct(38, 'Preparing scenes...');
      if (await until(ensureEarthGaia()) && !overlap) await until(earthGaiaWarmP);
      if (!bootWarming) return;
      setFilmPrepPct(58, 'Preparing scenes...');
      // The Story never comes to the planets. They wait for the free flight, see streamScenes.
      if (docEdition !== 'story' && await until(ensureSolar()) && !overlap) await until(solarWarmP);
      if (!bootWarming) return;
      setFilmPrepPct(74, 'Preparing scenes...');
      // A page in the background and a lost graphics context stop these links. They begin again with the next frame
      // that can draw, and nothing below runs before they are done.
      while (h) {
        await until(warmFrame());
        if (!bootWarming) return;
        repeatWarm.film = false;
        await until(warmHypFilmStages(h));
        if (!bootWarming) return;
        if (!repeatWarm.film) break;
      }
      await until(Promise.all([solarWarmP, earthGaiaWarmP]));
      if (!bootWarming) return;
      setFilmPrepPct(88, 'Finishing preload...');
      if (docEdition === 'story') await until(engineBuilt.then(rehearseStory));
      if (!bootWarming) return;
      if (serialBootWarm) waitForLinks();
    } catch { /* fall back to in-film streaming */ } finally {
      // The opening scene and the rehearsal of the interface can take longer than the film.
      await until(engineBuilt);
      // Stages that are still loading take care of themselves in ensureHypotheses.
      if (!bootWarming && !stage.disposed && serialBootWarm && hypotheses && !hypSerialWarmed) warmHypLater(hypotheses);
      endBoot();
    }
  }
  // Lost work that waits for a frame is part of the preparation, although no job runs yet.
  const filmPending = () => filmPrepBusy > 0 || !!filmPrep && waitingWarmups.has(repeatWarm);
  async function filmPrepared() {
    while (!stage.disposed && filmPending()) {
      // The frame that ends this wait has already put the repeat in the queue.
      if (!filmPrepBusy) { stage.request(); await nextWarmFrame(); }
      await filmPrep;
    }
  }
  function queueFilmPrep(fn) {
    filmPrepBusy++;
    filmPrep = (filmPrep || Promise.resolve()).then(fn).catch(() => {}).finally(() => {
      filmPrepBusy--;
      if (stage.disposed) return;
      // "Ready" follows the last job, also one that repeats lost work or still waits for a frame to do so.
      if (!filmPending()) setFilmPrepPct(100, 'Ready');
      // No frame has to come at the start screen, so the stages that waited begin here, also after a failure.
      resumeHypRest();
    });
    return filmPrep;
  }
  // A lost context invalidates completed links. In-flight planet queues
  // restart themselves. Rebuild completed work only at the opening screen.
  const repeatWarm = {
    solar:false, earth:false, film:false, background:false, pending:false,
    resume() {
      if (this.pending) return;
      this.pending = true;
      if (filmPrep) queueFilmPrep(repeatReadyScenes);
      else Promise.resolve().then(repeatReadyScenes).catch(() => {});
    }
  };
  resetWarmState = () => {
    cancelHypWarm?.();
    cancelHypWarm = null;
    const filmReady = bootWarming || filmPrepBusy > 0 || (hypSerialWarmed && (!!filmPrep || !hypRestWarm));
    hypSerialWarmed = false;
    hypRestWaiting = !!hypRestWarm && !atStartGate();
    // Links of the galaxies that are not done yet begin again by themselves.
    if (galaxiesThere) {
      galaxiesReady = null;
      galaxiesThere = false;
      void engineBuilt.then(rehearseGalaxies);
    }
    if (!atStartGate()) return;
    repeatWarm.solar ||= solarWarmed;
    repeatWarm.earth ||= earthGaiaWarmed;
    repeatWarm.film ||= !!hypotheses && filmReady;
    repeatWarm.background ||= !!hypRestWarm;
    if (repeatWarm.solar || repeatWarm.earth || repeatWarm.film || repeatWarm.background)
      waitForWarmFrame(repeatWarm);
  };
  async function repeatReadyScenes() {
    try {
      await Promise.all([solarWarmP, earthGaiaWarmP]);
      while (!stage.disposed && atStartGate()) {
        if (!canWarm()) { waitForWarmFrame(repeatWarm); return; }
        if (repeatWarm.solar) {
          repeatWarm.solar = false;
          await warmSolar(true);
        } else if (repeatWarm.earth) {
          repeatWarm.earth = false;
          await warmEarth(true);
        } else if (repeatWarm.film) {
          repeatWarm.film = false;
          if (!hypSerialWarmed) await warmHypFilmStages(hypotheses);
        } else {
          if (repeatWarm.background) hypRestWarm?.();
          repeatWarm.background = false;
          return;
        }
      }
      if (!stage.disposed && repeatWarm.background) hypRestWaiting = true;
      repeatWarm.solar = repeatWarm.earth = repeatWarm.film = repeatWarm.background = false;
    } finally { repeatWarm.pending = false; }
  }
  function filmBlocked(epoch) {
    if (epoch !== warmEpoch || stage.disposed) return true;
    if (canWarm()) return false;
    if (atStartGate()) {
      repeatWarm.film = true;
      waitForWarmFrame(repeatWarm);
    }
    return true;
  }
  function prepareFilm() {
    if (lean || caps.touch) return null;
    if (!filmPrep) queueFilmPrep(bootWarmSerial);
    return filmPrep;
  }
  function ensureHypotheses(visit = false) {
    if (hypotheses) return Promise.resolve(hypotheses);
    if (visit) hypFails = hypRetryAt = 0;
    if (hypFails >= MAX_SCENE_FAILS || performance.now() < hypRetryAt) return Promise.resolve(null);
    if (!hypPromise) {
      hypPromise = import('./scene-hypotheses.js')
        .then(m => m.createHypothesisStage({ lean, load: loadTex, maxAniso }))
        .then(s => {
          hypotheses = s;
          hypFails = 0;
          s.root.userData.shows = caseLayer;
          stage.own(s);
          warmAtRest();
          // Upload any textures referenced inside hypothesis stages (including 3D convection volume)
          // and compile nested hidden sub-meshes via compileChunkForcedVisible during idle ticks.
          const texList = [];
          const seenTex = new Set();
          s.scene.traverse(obj => {
            const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
            for (const m of mats) {
              if (!m) continue;
              if (m.map?.isTexture && !seenTex.has(m.map)) { seenTex.add(m.map); texList.push(m.map); }
              if (m.uniforms) {
                for (const u of Object.values(m.uniforms)) {
                  if (u?.value?.isTexture && !seenTex.has(u.value)) { seenTex.add(u.value); texList.push(u.value); }
                }
              }
            }
          });
          if (serialBootWarm) {
            // Film stages are linked by bootWarmSerial; the remaining stages link on first use behind
            // the case-open veil instead of freezing the film at ft 109 s. Without a Start Gate
            // (deep links) the film stages are linked later while the film is not playing.
            if (!bootWarming) warmHypLater(s);
          } else if (renderer?.compileAsync && s.getPrewarmItems) {
            hypRestWarm = () => {
              cancelHypWarm?.();
              const epoch = warmEpoch;
              cancelHypWarm = prewarmer.schedule(() => prepareRest(epoch), { delayMs:80, idleTimeoutMs:600 });
            };
            async function prepareRest(epoch) {
              if (epoch !== warmEpoch) return;
              cancelHypWarm = null;
              hypRestWaiting = false;
              const retry = () => { if (!stage.disposed && epoch === warmEpoch) hypRestWaiting = true; };
              // Not while the film plays: even with parallel compile, creating programs and uploading
              // textures costs main-thread and GPU-process time, and it cost 25-50 ms frames in the first
              // seconds of the Story. It runs behind the Start Gate, while paused, in Explore and after
              // the film, and the frame loop resumes it where it stopped. Exception: when the Start Gate
              // prep did not link the Act 6 film stages (deep links, touch, lean), the playing film links them
              // after Act 2 (ft 108 s), so Act 6 (ft 194 s) does not link them on first use.
              const shouldStop = () => epoch !== warmEpoch || activeSceneKey === 'hypotheses' ||
                stage.disposed || !canWarm() || hypRestBlockedByFilm();
              for (const t of texList) {
                if (shouldStop()) return retry();
                const props = renderer.properties?.get?.(t);
                if (!props || props.__version !== t.version) {
                  // On a phone this can run beside the opening. The upload waits while a title fades.
                  await calm();
                  if (shouldStop()) return retry();
                  try { renderer.initTexture(t); } catch { /* ignore */ }
                  await new Promise(r => setTimeout(r, 40));
                }
              }
              if (shouldStop()) return retry();
              const items = s.getPrewarmItems();
              if (!hypSerialWarmed) {
                // No Start Gate prep links the film stages: link them first; the rest then waits for a
                // pause or for Explore.
                const filmKeys = hypFilmKeys(s);
                const filmDone = await filmStagePrewarmer.run(items.filter(it => filmKeys.has(it.key)), {
                  camera,
                  scene: s.scene,
                  shouldYield: shouldStop
                });
                if (!filmDone || shouldStop()) return retry();
                hypSerialWarmed = true;
              }
              const finished = await prewarmer.run(items, {
                camera,
                scene: s.scene,
                shouldYield: shouldStop
              });
              if (!finished) retry();
            }
            hypRestWarm();
          }
          hypTexList = texList;
          return s;
        })
        .catch(e => {
          hypPromise = null;
          if (stage.disposed || e?.name === 'AbortError') return null;
          hypFails++;
          hypRetryAt = performance.now() + 2500 * hypFails;
          warmAtRest();
          console.error(`Hypothesis stage failed (attempt ${hypFails}/${MAX_SCENE_FAILS}):`, e);
          return null;
        });
    }
    return hypPromise;
  }

  // State machine
  const duration = narration.duration || 270;
  let mode = 'film'; // 'film' | 'free' | 'case'
  let time = clamp(start, 0, duration);
  let simTime = 0;
  let isPaused = paused || reduced;
  let rate = 1;
  let activeSceneKey = null;
  let mapFilter = 'all', shownKind = null;
  let lastFilmAct5Key = null;
  let realGalaxiesVisible = false;
  let starSetsShown = '', starSetsAway = null, starSetsBehind = false, starBackdrop = .6;
  // What the list of stars adds to the picture of Explore: rings that mark distances, and the lines that show how the disc is warped.
  let rings = false, discWarp = false, ringLight = 0, warpLight = 0, guidesFading = false, userStars = null;
  let activeCaseObj = null;
  let activeCaseModelOverride = null;
  let caseBare = false;
  let caseFromFilm = false;
  let casePhase = 0.5;
  let casePhasePlaying = true;
  let caseAutoTrack = true;
  let casePauseHold = 0;
  let caseScrubbing = false;
  let caseFlyPastTimer = 0;
  let caseStagePhaseSmooth = 0.5;
  let caseUnwrappedSmooth = 0.5;
  let caseLastEventIdx = -1;
  let caseFoldPhase = 0.5;
  let caseEvMagSmooth = 0;
  const FOLD_ORBIT_SEC = 14.0;
  const MIN_TRUE_ORBIT_SEC = 10.0;
  const getCasePlayRate = (zoomed) => (zoomed ? 0.032 : 0.016);
  const caseFluxSmooth = { g: 1, bp: 1, rp: 1 };
  let caseFluxInit = false;
  let casePhaseSnap = true;
  let caseLoopWrapped = false;
  // How much of the light curve has run since the visitor last did something.
  let casePlayed = 0, casePlayedFrom = 0;
  let preCaseReturn = null;
  let activeCaseFluxRange = null;
  let focusSfxTimer = null;
  let caseVoiceTimer = null;
  // People look first and read after. A star that was just opened stands alone for a second, counted from the
  // moment it can be seen. Then its words and its voice begin together.
  const STAR_FIRST_SEC = 1;
  let starFirst = -1, tellStar = null;
  function endStarFirst(tell = false) {
    const then = tellStar;
    tellStar = null;
    if (starFirst < 0) return;
    starFirst = -1;
    hud.setStarFirst?.(false);
    if (tell) then?.();
  }
  const _prevFreePos = new T.Vector3();
  const _freeStepDir = new T.Vector3(0, 0, -1);
  const _actState = {
    mapMode: -1, selectedIdx: -1, hoveredIdx: -1, time: 0, viewH: 914, camDistToSun: 1,
    gridOpacity: 0, warpOpacity: 0, tileOpacity: 0, tileProgress: 0,
    reveal: 0, asteroidOpacity: 0, contextVisible: false, nebulaeOpacity: 0,
    filterArtefacts: 0, filterKnown: 0, filterTierA: 0, filterTierAUnknown: 0,
    filterDeep: 0, filterExo: 0, filterHighlights: 0, raysAlpha: 0
  };
  let orbitHintTimer = 0;
  const NO_STARS = [];

  // Cached real-lightcurve dip/peak clusters so every 3D hypothesis stays locked to measured Gaia DR4 epochs.
  const dipCache = new Map();

  const fadeGuide=(now,to,sec)=>reduced||Math.abs(to-now)<.004?to:now+(to-now)*(1-Math.exp(-6*sec));
  function applyMapFilter(key) {
    const before = mapFilter, chosen = FILTER_BY_KEY.has(key) && key !== 'all';
    mapFilter = chosen ? key : 'all';
    cosmic.setWalkableFilter?.(chosen ? FILTER_BY_KEY.get(mapFilter).pred : null);
    // One kind of star stands alone in the picture. The 41,275 checked stars behind it come back with the full list.
    if (chosen && userStars === null) { userStars = cosmic.starSets.choice; cosmic.starSets.choose('closer'); }
    else if (!chosen && userStars !== null) { cosmic.starSets.choose(userStars); userStars = null; }
    if (before !== mapFilter) {
      const kind = FILTER_BY_KEY.get(mapFilter);
      const all = chosen ? allStars.filter(kind.pred) : [];
      // unplaced: a star without a sure distance has no place in the map, only a direction in the sky of the Sun.
      shownKind = chosen ? { label: kind.label, note: kind.note, count: all.length, unplaced: all.filter(star => !hasPlace(star)).length } : null;
      tellStarSets();
    }
    stage.request(2);
    return mapFilter;
  }
  applyMapFilter(mapFilter);
  const leftOut = cs => !cs.isContext && !FILTER_BY_KEY.get(mapFilter).pred(cs);
  /** A star that the chosen kind leaves out brings all kinds back, or its place in the sky would be empty, now or on the way back. */
  function showItsKind(cs) { if (leftOut(cs)) { applyMapFilter('all'); hud.showStarKind?.('all'); } }

  function getEffectiveCase(cs) {
    if (!cs) return null;
    // A bare star shows no cause. Stages that draw one as part of the star give way to the observed stage.
    if (caseBare && !cs.isContext) return OBSERVATIONAL_DIP_STAGES.has(cs.stageType) ? cs : { ...cs, stageType: 'single-dip' };
    if (!activeCaseModelOverride) return cs;
    return { ...cs, stageType: activeCaseModelOverride, _isHypothesisOverride: true };
  }

  function refreshExample(hyp,caseObj){
    const effective=getEffectiveCase(caseObj);
    hyp?.setCase(effective);
    let min=1,max=1;
    if(hyp&&!caseObj.isContext){
      for(let i=0;i<=48;i++){
        const g=hyp.getFluxAt(i/48,effective)?.g;
        if(Number.isFinite(g)){min=Math.min(g,min);max=Math.max(g,max)}
      }
    }
    activeCaseFluxRange={min,max};
  }

  function getLandingDay(caseObj, real) {
    if (!caseObj) return 2667;
    const isBright = caseObj.stageType === 'brightening' || caseObj.stageType === 'brightening-outburst' || caseObj.stageType === 'flare-star' || caseObj.event_sign === 'brightening';
    const hasReal = !!(real && Array.isArray(real.t_day) && real.t_day.length > 0);
    if (Number.isFinite(caseObj.t_deep)) {
      const target = caseObj.t_deep;
      if (hasReal) {
        let bestI = -1;
        for (let i = 0; i < real.t_day.length; i++) {
          const dt = Math.abs(real.t_day[i] - target);
          const g = real.flux_g[i];
          if (dt > 1.5 || !Number.isFinite(g)) continue;
          const mk = !!(real.marked && real.marked[i]);
          if (bestI < 0) { bestI = i; continue; }
          const bMk = !!(real.marked && real.marked[bestI]);
          if (mk && !bMk) { bestI = i; continue; }
          if (mk === bMk && (isBright ? g > real.flux_g[bestI] : g < real.flux_g[bestI])) bestI = i;
        }
        if (bestI >= 0) return real.t_day[bestI];
      }
      return target;
    }
    if (hasReal) {
      if (isBright) {
        let bestI = 0;
        for (let i = 1; i < real.t_day.length; i++) {
          if (real.flux_g[i] > real.flux_g[bestI]) bestI = i;
        }
        return real.t_day[bestI];
      }
      if (real.marked) {
        let bestI = -1;
        for (let i = 0; i < real.t_day.length; i++) {
          if (real.marked[i] && Number.isFinite(real.flux_g[i])) {
            if (bestI < 0 || real.flux_g[i] < real.flux_g[bestI]) bestI = i;
          }
        }
        if (bestI >= 0) return real.t_day[bestI];
      }
      if (Number.isFinite(caseObj.eventCenterDay)) return caseObj.eventCenterDay;
      let bestI = 0;
      for (let i = 1; i < real.t_day.length; i++) {
        if (real.flux_g[i] < real.flux_g[bestI]) bestI = i;
      }
      return real.t_day[bestI];
    }
    return Number.isFinite(caseObj.eventCenterDay) ? caseObj.eventCenterDay : 2667;
  }

  function interpBand(tArr, vArr, gArr, tCur, isColor, row = -1) {
    if (!Array.isArray(vArr) || vArr.length !== tArr.length) return 1.0;
    if (row >= 0 && Number.isFinite(vArr[row]) && (!isColor || Math.abs(vArr[row] - gArr[row]) <= 0.85)) return vArr[row];
    let lo = -1, hi = -1;
    for (let i = 0; i < tArr.length; i++) {
      const v = vArr[i];
      if (!Number.isFinite(v)) continue;
      if (isColor && gArr && Number.isFinite(gArr[i]) && Math.abs(v - gArr[i]) > 0.85) continue;
      if (tArr[i] <= tCur) lo = i;
      if (tArr[i] >= tCur && hi < 0) { hi = i; break; }
    }
    if (lo < 0 && hi < 0) return 1.0;
    if (lo < 0) return vArr[hi];
    if (hi < 0 || lo === hi) return vArr[lo];
    const dt = tArr[hi] - tArr[lo];
    const f = dt > 1e-6 ? clamp((tCur - tArr[lo]) / dt, 0, 1) : 0;
    return lerp(vArr[lo], vArr[hi], f);
  }

  // Baseline-separated event clustering: do NOT split a single long dip along Gaia's ~20-45 day scan gaps.
  // Two dip visits stay in the same event unless a bright baseline point lies between them (or gap > 180 d),
  // while visits within <= 2.5 d always stay grouped so one noisy epoch never splits a 4.2 h FoV pair.
  // The visits at which the star was faintest, or with up those at which it was brightest.
  function getDipCenters(caseObj, real, up = false) {
    const key = up ? caseObj.id + '+' : caseObj.id;
    if (dipCache.has(key)) return dipCache.get(key);
    const centers = [];
    if (real && Array.isArray(real.t_day) && real.t_day.length > 0) {
      const n = real.t_day.length;
      const isPlanet = caseObj.stageType === 'exoplanet-transit' || caseObj.stageType === 'known-planet-candidate';
      const depthRef = Math.max(0.015, Math.abs(caseObj.g_depth || 0.08));
      const dipThresh = isPlanet ? 0.014 : Math.max(0.028, Math.min(0.18, depthRef * 0.36));
      const baseThresh = isPlanet ? 0.008 : Math.max(0.010, Math.min(0.028, dipThresh * 0.42));
      let sorted = true;
      for (let i = 1; i < n; i++) {
        if (real.t_day[i] < real.t_day[i - 1]) { sorted = false; break; }
      }
      const order = sorted ? null : Array.from({ length: n }, (_, i) => i).sort((a, b) => real.t_day[a] - real.t_day[b]);
      let cur = null;
      let sawBaseline = false;
      for (let k = 0; k < n; k++) {
        const i = order ? order[k] : k;
        const t = real.t_day[i];
        const g = up ? 2 - real.flux_g[i] : real.flux_g[i];
        if (!Number.isFinite(t) || !Number.isFinite(g)) continue;
        const mk = !!(real.marked && real.marked[i]);
        const drop = 1 - g;
        if (drop < baseThresh) {
          sawBaseline = true;
          continue;
        }
        if (!(mk || drop >= dipThresh)) continue;
        const sameEvent = cur && ((t - cur.lastT) <= 2.5 || (!sawBaseline && (t - cur.lastT) <= 180));
        if (sameEvent) {
          cur.lastT = t;
          cur.count += 1;
          if (g < cur.minG) { cur.minG = g; cur.t = t; }
        } else {
          if (cur) centers.push(cur);
          cur = { t, firstT: t, lastT: t, minG: g, count: 1 };
        }
        sawBaseline = false;
      }
      if (cur) centers.push(cur);
    }
    if (!centers.length && Number.isFinite(caseObj.eventCenterDay)) {
      const c = caseObj.eventCenterDay;
      centers.push({ t: c, firstT: c, lastT: c, minG: 1 - (caseObj.g_depth || 0.1), count: 1 });
    }
    centers.sort((a, b) => a.t - b.t);
    dipCache.set(key, centers);
    return centers;
  }

  // Maps mission day tCur onto a single calm front-arc pass (0..1, 0.5 = dip minimum) for each observed event.
  // Never invents a 360-deg orbit between scan gaps; outside an event's crossing it rests at 0 or 1 (faded out).
  function computeArcPhase(tCur, dips, spanRef, fromFilm) {
    if (!dips || !dips.length) return { phase: 0.5, unwrapped: 0.5, eventIdx: 0 };
    let k = 0;
    for (let i = 0; i < dips.length - 1; i++) {
      if (tCur >= 0.5 * (dips[i].t + dips[i + 1].t)) k = i + 1;
    }
    const d = dips[k];
    const firstT = Number.isFinite(d.firstT) ? d.firstT : d.t;
    const lastT = Number.isFinite(d.lastT) ? d.lastT : d.t;
    const rawSpan = Math.max(0, lastT - firstT);
    const minHalf = fromFilm
      ? Math.max(48, spanRef * 0.34)
      : clamp(spanRef * 0.16, 0.35, 65);
    const pad = Math.max(rawSpan * 0.18, minHalf * 0.45);
    const maxHalf = fromFilm ? Infinity : Math.max(spanRef * 0.65, minHalf);
    let halfLeft = Math.min(maxHalf, Math.max((d.t - firstT) + pad, minHalf));
    let halfRight = Math.min(maxHalf, Math.max((lastT - d.t) + pad, minHalf));
    if (k > 0) {
      const midPrev = 0.5 * (dips[k - 1].t + d.t);
      halfLeft = Math.min(halfLeft, Math.max(0.25, (d.t - midPrev) * 0.94));
    }
    if (k < dips.length - 1) {
      const midNext = 0.5 * (d.t + dips[k + 1].t);
      halfRight = Math.min(halfRight, Math.max(0.25, (midNext - d.t) * 0.94));
    }
    // While a long dimming lasts, whatever causes it stays in front of the star. It leaves when the light comes back.
    const IN_FRONT = 0.14;
    const way = (gap, wide, half) => {
      const edge = Math.min(wide, half * .75); // the way out always has room, also when the time window is cut short
      const plain = gap / (2 * half);
      if (fromFilm || edge / (2 * half) <= IN_FRONT) return plain;
      return gap <= edge ? IN_FRONT * gap / edge : IN_FRONT + (0.5 - IN_FRONT) * (gap - edge) / Math.max(half - edge, 1e-6);
    };
    const phase = tCur <= d.t
      ? clamp(0.5 - way(d.t - tCur, d.t - firstT, halfLeft), 0, 0.5)
      : clamp(0.5 + way(tCur - d.t, lastT - d.t, halfRight), 0.5, 1);
    return { phase, unwrapped: phase, eventIdx: k };
  }

  // Maps periodic orbital models (eclipsing-binary / known-period exoplanet) onto real (t - t0) / period_d
  // when calm (>= MIN_TRUE_ORBIT_SEC per orbit), or onto a fixed phase-folded cadence (FOLD_ORBIT_SEC) to prevent aliasing.
  function computePeriodicPhase(caseObj, tCur, dips, spanRef, opts = {}) {
    const per = Number(caseObj.period_d);
    const hasPer = Number.isFinite(per) && per > 0;
    // A star opens on its deepest visit, so the eclipse belongs there. The first dip can be the other eclipse of an uneven beat. The film keeps its own clock.
    const t0 = (opts.fromFilm ? dips?.[0]?.t : getLandingDay(caseObj, getRealLc(caseObj))) ?? (Number.isFinite(caseObj.eventCenterDay) ? caseObj.eventCenterDay : 2667);
    const dps = (Number.isFinite(opts.daysPerSec) && opts.daysPerSec > 0) ? opts.daysPerSec : (spanRef * 0.016);
    if (hasPer) {
      if (per / dps < MIN_TRUE_ORBIT_SEC) {
        if (opts.scrubbing) {
          const phi = 0.5 + (tCur - t0) / per;
          return { phase: ((phi % 1) + 1) % 1, unwrapped: phi, isPhaseFolded: true, periodDays: per };
        }
        return { phase: ((caseFoldPhase % 1) + 1) % 1, unwrapped: caseFoldPhase, isPhaseFolded: true, periodDays: per };
      }
      const phi = 0.5 + (tCur - t0) / per;
      return { phase: ((phi % 1) + 1) % 1, unwrapped: phi, isPhaseFolded: false, periodDays: per };
    }
    // Illustrative hypothesis without a known period: one calm orbit anchored to the primary dip (never forced per scan gap).
    const calmPeriod = Math.max(spanRef * 0.65, dps * 18.0, 180);
    const phi = 0.5 + (tCur - t0) / calmPeriod;
    return { phase: ((phi % 1) + 1) % 1, unwrapped: phi, isPhaseFolded: false, periodDays: null };
  }

  // Build/lookup real normalized lightcurve object (full epoch array for all 1,915 walkable stars)
  const markedLcCache = new Map();
  function getRealLc(caseObj) {
    if (!caseObj || caseObj.isContext) return null;
    const sid = String(caseObj.source_id || caseObj.id);
    if (lightcurves && lightcurves[sid]) return lightcurves[sid];
    const hydrated = getLightcurve?.(sid);
    if (hydrated) return hydrated;
    if (Array.isArray(caseObj.markedLc) && caseObj.markedLc.length) {
      if (!markedLcCache.has(caseObj.id)) {
        const t_day = [], flux_g = [], flux_bp = [], flux_rp = [], flux_g_err = [], marked = [];
        for (const row of caseObj.markedLc) {
          t_day.push(row[0]); flux_g.push(row[1]); flux_bp.push(row[2]); flux_rp.push(row[3]); flux_g_err.push(row[4]); marked.push(1);
        }
        markedLcCache.set(caseObj.id, { t_day, flux_g, flux_bp, flux_rp, flux_g_err, marked, markedOnly: true });
      }
      return markedLcCache.get(caseObj.id);
    }
    return null;
  }

  function sampleRealEvent(caseObj, uiPhase, win0, win1, opts = {}) {
    const real = getRealLc(caseObj);
    const hasReal = !!(real && Array.isArray(real.t_day) && real.t_day.length > 2);
    if (!hasReal) return { stagePhase: uiPhase, unwrappedPhase: uiPhase, isPeriodic: false, isArc: false, isPhaseFolded: false, periodDays: null, eventIdx: -1, realFlux: null, precessOff: 0, tCur: 2667 };

    const winSpan = Math.max(1, win1 - win0);
    const spanRef = (Number.isFinite(opts.sweepSpan) && opts.sweepSpan > 0) ? opts.sweepSpan : winSpan;
    const tCur = win0 + clamp(uiPhase, 0, 1) * winSpan;
    // Multiple visits can have the same published time. Respect the exact
    // manually selected row while paused, including its usable colours.
    const row = opts.oddity?.index ?? (opts.scrubbing && !opts.fromFilm ? hud.pinnedVisit(real, tCur) : -1);
    const g = interpBand(real.t_day, real.flux_g, null, tCur, false, row);
    const bp = interpBand(real.t_day, real.flux_bp, real.flux_g, tCur, true, row);
    const rp = interpBand(real.t_day, real.flux_rp, real.flux_g, tCur, true, row);
    const realFlux = { g, bp, rp };
    let stagePhase = 0.5;
    let unwrappedPhase = 0.5;
    let isPeriodic = false;
    let isArc = false;
    let isPhaseFolded = false;
    let periodDays = (Number.isFinite(Number(caseObj.period_d)) && Number(caseObj.period_d) > 0) ? Number(caseObj.period_d) : null;
    let eventIdx = -1;
    let precessOff = 0;

    const st = activeCaseModelOverride || caseObj.stageType;
    if (WHOLE_SWEEP.has(st)) {
      // One turn of the scene for one sweep through the curve, with its dip on the deepest visit. The end of a sweep meets the start of the next.
      unwrappedPhase = 0.5 + (tCur - getLandingDay(caseObj, real)) / winSpan;
      stagePhase = ((unwrappedPhase % 1) + 1) % 1;
      isPeriodic = true;
    } else if (st === 'plateau-eclipse') {
      const evC = Number.isFinite(caseObj.eventCenterDay) ? caseObj.eventCenterDay : 3350;
      const evS = Math.max(80, caseObj.eventSpanDays || 360);
      const tStart = evC - evS * 0.48;
      const tFlat = evC + evS * 0.12;
      if (tCur <= tStart) stagePhase = lerp(0.02, 0.25, clamp((tCur - win0) / Math.max(10, tStart - win0), 0, 1));
      else if (tCur <= tFlat) stagePhase = lerp(0.25, 0.55, (tCur - tStart) / Math.max(10, tFlat - tStart));
      else stagePhase = lerp(0.55, 0.96, clamp((tCur - tFlat) / Math.max(10, win1 - tFlat), 0, 1));
      unwrappedPhase = stagePhase;
    } else if (st === 'dust-disk' || st === 'ringed-companion' || st === 'dust-cloud' || st === 'long-fade') {
      const dips = getDipCenters(caseObj, real);
      if (st === 'dust-cloud' && dips.length >= 2) {
        const arc = computeArcPhase(tCur, dips, spanRef, !!opts.fromFilm);
        unwrappedPhase = arc.unwrapped;
        stagePhase = arc.phase;
        isArc = true;
        eventIdx = arc.eventIdx;
      } else {
        const evC = Number.isFinite(caseObj.eventCenterDay) ? caseObj.eventCenterDay : (dips[0]?.t ?? 3000);
        const evS = Math.max(140, caseObj.eventSpanDays || 480);
        stagePhase = clamp(0.5 + (tCur - evC) / (evS * 1.25), 0.02, 0.98);
        unwrappedPhase = stagePhase;
      }
    } else if (st === 'be-star-envelope' || st === 'known-emission-star') {
      const dips = getDipCenters(caseObj, real, gasAddsLight({ stageType: st, event_sign: caseObj.event_sign }));
      if (dips.length >= 2) {
        let k = 0;
        for (let i = 0; i < dips.length - 1; i++) {
          if (tCur >= 0.5 * (dips[i].t + dips[i + 1].t)) k = i + 1;
        }
        const midPrev = k === 0 ? dips[0].t - 320 : 0.5 * (dips[k - 1].t + dips[k].t);
        const midNext = k === dips.length - 1 ? dips[k].t + 380 : 0.5 * (dips[k].t + dips[k + 1].t);
        const dk = dips[k].t;
        if (tCur <= dk) unwrappedPhase = k + lerp(0.0, 0.33, clamp((tCur - midPrev) / Math.max(1, dk - midPrev), 0, 1));
        else unwrappedPhase = k + lerp(0.33, 1.0, clamp((tCur - dk) / Math.max(1, midNext - dk), 0, 1));
        stagePhase = ((unwrappedPhase % 1) + 1) % 1;
        isPeriodic = true;
      } else {
        const evC = Number.isFinite(caseObj.eventCenterDay) ? caseObj.eventCenterDay : (dips[0]?.t ?? 3000);
        const evS = Math.max(120, caseObj.eventSpanDays || 340);
        const half = evS * 0.55;
        if (tCur < evC - half) stagePhase = 0.06;
        else if (tCur <= evC) stagePhase = lerp(0.06, 0.33, (tCur - (evC - half)) / half);
        else stagePhase = lerp(0.33, 0.92, clamp((tCur - evC) / (evS * 1.6), 0, 1));
        unwrappedPhase = stagePhase;
      }
    } else if (st === 'brightening' || st === 'brightening-outburst' || st === 'flare-star') {
      stagePhase = clamp((tCur - win0) / Math.max(1, win1 - win0), 0, 1);
      unwrappedPhase = stagePhase;
    } else if (st === 'artefact-epsl' || st === 'instrument-artefact') {
      const evC = Number.isFinite(caseObj.eventCenterDay) ? caseObj.eventCenterDay : (Number.isFinite(caseObj.t_deep) ? caseObj.t_deep : 1689);
      const halfW = clamp(winSpan * 0.04, 10, 65);
      stagePhase = clamp(0.5 + ((tCur - evC) / halfW) * 0.12, 0.05, 0.95);
      unwrappedPhase = stagePhase;
    } else if (st === 'eclipsing-binary' || st === 'known-eclipsing-binary') {
      const dips = getDipCenters(caseObj, real);
      const orb = computePeriodicPhase(caseObj, tCur, dips, spanRef, opts);
      unwrappedPhase = orb.unwrapped;
      stagePhase = orb.phase;
      isPeriodic = true;
      isPhaseFolded = orb.isPhaseFolded;
      periodDays = orb.periodDays;
    } else if (st === 'exoplanet-transit' || st === 'known-planet-candidate') {
      const dips = getDipCenters(caseObj, real);
      if (periodDays) {
        const orb = computePeriodicPhase(caseObj, tCur, dips, spanRef, opts);
        unwrappedPhase = orb.unwrapped;
        stagePhase = orb.phase;
        isPeriodic = true;
        isPhaseFolded = orb.isPhaseFolded;
      } else {
        const arc = computeArcPhase(tCur, dips, spanRef, !!opts.fromFilm);
        unwrappedPhase = arc.unwrapped;
        stagePhase = arc.phase;
        isArc = true;
        eventIdx = arc.eventIdx;
      }
    } else if (st === 'single-dip' || st === 'repeated-dips' || st === 'box-dip' || st === 'complex-dips') {
      let dips = getDipCenters(caseObj, real);
      const view = opts.oddity;
      if (view) {
        // Restrict the Story animation to events in the displayed interval.
        // An isolated noisy visit before the twin dips is not a third crossing.
        view.dips ??= dips.filter(d => d.t >= view.start && d.t <= view.end);
        dips = view.dips;
      }
      const arc = computeArcPhase(tCur, dips, spanRef, !!opts.fromFilm);
      unwrappedPhase = arc.unwrapped;
      stagePhase = arc.phase;
      isArc = true;
      eventIdx = arc.eventIdx;
    } else {
      stagePhase = uiPhase;
      unwrappedPhase = uiPhase;
    }
    return { stagePhase: clamp(stagePhase, 0, 1), unwrappedPhase, isPeriodic, isArc, isPhaseFolded, periodDays, eventIdx, realFlux, precessOff, tCur };
  }

  function smoothCaseEvent(ev, dt, instant) {
    if (caseLoopWrapped) {
      caseLoopWrapped = false;
      if (ev.isPeriodic) {
        // Re-align unwrapped phase by shortest signed arc (<= 180 deg) so loop restarts never unwind backwards.
        const diff = ((ev.unwrappedPhase - caseUnwrappedSmooth + 0.5) % 1 + 1) % 1 - 0.5;
        caseUnwrappedSmooth = ev.unwrappedPhase - diff;
      } else {
        casePhaseSnap = true;
      }
    }
    // Snap across the invisible midpoint between two distinct arc events so an occulter never zips backward across the star.
    const arcEventChanged = !!(ev.isArc && caseLastEventIdx >= 0 && ev.eventIdx >= 0 && ev.eventIdx !== caseLastEventIdx);
    caseLastEventIdx = ev.isArc ? (ev.eventIdx ?? -1) : -1;
    const snap = instant || casePhaseSnap || arcEventChanged || (ev.realFlux && !caseFluxInit);
    if (snap) {
      caseUnwrappedSmooth = ev.isPeriodic ? ev.unwrappedPhase : ev.stagePhase;
      caseStagePhaseSmooth = ev.stagePhase;
      if (ev.realFlux) {
        caseFluxSmooth.g = ev.realFlux.g;
        caseFluxSmooth.bp = ev.realFlux.bp;
        caseFluxSmooth.rp = ev.realFlux.rp;
        caseFluxInit = true;
      }
      casePhaseSnap = false;
    } else {
      if (ev.isPeriodic) {
        caseUnwrappedSmooth = damp(caseUnwrappedSmooth, ev.unwrappedPhase, 7.5, dt);
        caseStagePhaseSmooth = ((caseUnwrappedSmooth % 1) + 1) % 1;
      } else {
        caseStagePhaseSmooth = damp(caseStagePhaseSmooth, ev.stagePhase, 8.5, dt);
        caseUnwrappedSmooth = caseStagePhaseSmooth;
      }
      if (ev.realFlux) {
        caseFluxSmooth.g = damp(caseFluxSmooth.g, ev.realFlux.g, 7.0, dt);
        caseFluxSmooth.bp = damp(caseFluxSmooth.bp, ev.realFlux.bp, 7.0, dt);
        caseFluxSmooth.rp = damp(caseFluxSmooth.rp, ev.realFlux.rp, 7.0, dt);
      }
    }
    return {
      stagePhase: caseStagePhaseSmooth,
      realFlux: ev.realFlux ? caseFluxSmooth : null,
      snapped: snap
    };
  }

  const caseOrbit = { yaw: 0, pitch: 0, zoom: 1, tYaw: 0, tPitch: 0, tZoom: 1, look: 0 };
  const filmLook = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 };

  // Fly-in transitions between the Milky Way and a star
  let reenterCooldown = 0; // global grace period after exiting any star (prevents snagging neighbours while backing out)
  let lastWheelDir = 0; // -1 = zooming in, +1 = zooming out
  let caseSubText = '';
  let caseSubCueId = null;
  let caseSubStart = 0;
  let enteringStar = false;
  let transitionVeil = 0;
  let morphVeil = 0;

  // Lens continuity: every scene writes its full grade (bloom, exposure, knee, sharpness, grade) each frame;
  // the engine then adapts the real lens toward that target like a camera's metering (~0.3 s), so match-cuts
  // (e.g. Solar -> Europe at 44 s) and mode handoffs never pop the bloom threshold or exposure in one frame.
  // Seeks snap instantly so scrubbing always shows the exact graded frame.
  const LENS_ADAPT_RATE = 7.0;
  const _lensSm = new Float64Array(8);
  let lensSnap = true;
  function settleLens(sec) {
    const g = lens.grade;
    const kU = lens.uniforms.knee;
    const tgt0 = lens.bloom, tgt1 = lens.exposure, tgt2 = kU.value, tgt3 = lens.sharpness;
    if (lensSnap) {
      lensSnap = false;
      _lensSm[0] = tgt0; _lensSm[1] = tgt1; _lensSm[2] = tgt2; _lensSm[3] = tgt3;
      _lensSm[4] = g.x; _lensSm[5] = g.y; _lensSm[6] = g.z; _lensSm[7] = g.w;
      return;
    }
    const k = -Math.expm1(-LENS_ADAPT_RATE * sec);
    _lensSm[0] += (tgt0 - _lensSm[0]) * k; _lensSm[1] += (tgt1 - _lensSm[1]) * k;
    _lensSm[2] += (tgt2 - _lensSm[2]) * k; _lensSm[3] += (tgt3 - _lensSm[3]) * k;
    _lensSm[4] += (g.x - _lensSm[4]) * k; _lensSm[5] += (g.y - _lensSm[5]) * k;
    _lensSm[6] += (g.z - _lensSm[6]) * k; _lensSm[7] += (g.w - _lensSm[7]) * k;
    lens.bloom = _lensSm[0];
    lens.exposure = _lensSm[1];
    kU.value = _lensSm[2];
    lens.sharpness = clamp(_lensSm[3], 0, 1);
    g.set(_lensSm[4], _lensSm[5], _lensSm[6], _lensSm[7]);
  }
  // Shared cosmic-scale grade for Act 7 and Free Flight (Cosmos) so no mode inherits a stale
  // bloom knee / saturation from the last hypothesis stage it visited.
  function applyCosmicGrade(bloom, exposure, sharpness = 0.22) {
    lens.bloom = bloom;
    lens.exposure = exposure;
    lens.sharpness = sharpness;
    lens.uniforms.knee.value = 0.58;
    lens.grade.set(1.02, 1.05, 0, 0.09);
  }

  // Portrait reframing: landscape keyframes park some hero subjects off-center to leave room for the
  // right-hand infographic; on narrow portrait screens that crops them at the left edge. Yaw the
  // camera (no translation, so parallax and scale stay honest) to pull the hero toward the center.
  // Shift the projection into the space left by the controls. Keep the
  // same physical sightline for transits and shadow calculations.
  const filmOrigin=new T.Vector3();
  function composeStar(layout,point){
    if(!layout)return;
    const {x,y,scale}=layout;
    const p=camera.projectionMatrix;
    const m=p.elements;
    m[0]*=scale;m[5]*=scale;
    (point?filmOrigin.copy(point):filmOrigin.set(0,0,0)).project(camera);
    m[8]+=filmOrigin.x-(x*2-1);
    m[9]+=filmOrigin.y-(1-y*2);
    camera.projectionMatrixInverse.copy(p).invert();
  }
  // A frame sets its camera first. Whatever follows reads the place and the lens of this very frame, also just
  // after a screen has turned or another mode has left its own lens. The end of the frame fits the field for good.
  function aimCamera() {
    const field = camera.fov;
    camera.fov = fitVerticalFov(field, camera.aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    camera.fov = field;
  }
  const _reframeP = new T.Vector3();
  const _reframeA = new T.Vector3();
  function reframeToward(x, y, z, weight) {
    if (!(weight > 0.001)) return;
    camera.updateMatrixWorld();
    _reframeP.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    if (_reframeP.z > -1e-6) return;
    const yaw = Math.atan2(_reframeP.x, -_reframeP.z);
    camera.rotateY(-yaw * clamp(weight, 0, 1));
  }

  // Smooth in-domain glide for Solar System Free Flight planet/moon jumps + locked orbit-focus
  let dragging=false,dragDist=0,lastX=0,lastY=0;
  let freeGlide = null;
  let motionYaw=null;
  function cancelPassage(){
    if(freeGlide?.arrival)audio.cancelArrival?.();
  }
  function preparePassage(kind){
    if(!freeGlide||!kind)return;
    freeGlide.arrival=kind;
    void audio.prepareArrival?.(kind);
  }
  function voiceOf(star){
    return star?.kind==='black-hole'?'blackhole':'star';
  }
  let freeStopKey = null;
  let sightline=null;
  function releaseDiscoveryView(){
    if(sightline){
      sightline=null;
      freeStopKey='solar_sky';
      hud.setActiveFreeStop?.(freeStopKey);
      return;
    }
    if(freeStopKey!=='study'&&freeStopKey!=='discover')return;
    if(freeStopKey==='study')hud.setActiveFreeStop?.('galaxy');
    freeStopKey=null;
  }
  let locatedStar=null;
  let focusNebula=null,focusNeighbour=null;
  const starAxis=new T.Vector3();
  function starApproach(h,origin=freePos){
    starAxis.set(origin.x-h.x,origin.y-h.y,origin.z-h.z);
    if(starAxis.lengthSq()<1e-10)starAxis.set(.31,.46,.83);
    return starAxis.normalize();
  }
  // Outside the bright bulge, with the bar and the first dust lanes in view.
  const BAR_VIEW=[.30,.20,.47];
  function starReach(h){
    return clamp(Math.hypot(h.x-SOLAR_X,h.y-SOLAR_Y,h.z-SOLAR_Z)*.22,.0007,.009);
  }
  // On a small screen the open list of stars covers the middle of the picture. The camera then steps aside without turning,
  // so that its subject stands in the middle of the free part.
  const besideF = new T.Vector3(), besideR = new T.Vector3();
  function stepBeside(eye, aim) {
    const free = hud.freeCentre?.();
    if (!free) return;
    const far = besideF.subVectors(aim, eye).length(), high = Math.tan(fitVerticalFov(52, camera.aspect) * Math.PI / 360) * far;
    besideF.divideScalar(far);
    besideR.set(-besideF.z, 0, besideF.x).normalize();
    const aside = (1 - 2 * free.x) * high * camera.aspect, up = (2 * free.y - 1) * high;
    for (const p of [eye, aim]) p.addScaledVector(besideR, aside);
    besideR.cross(besideF);
    for (const p of [eye, aim]) p.addScaledVector(besideR, up);
  }
  const starScreen = new T.Vector3();
  const starMarker = {visible:true,x:0,y:0,id:'',depth:.015,chosen:true,caseObj:null,lm:{kind:'star'}};
  let freeFollow = null; // { key, lastPos: Vector3 }
  let solarFocus = null; // { key, az, el, dist, tAz, tEl, tDist, worldR, minDist, maxDist, isMoving }
  const _gQuatA = new T.Quaternion();
  const _gQuatB = new T.Quaternion();
  const _gQuatCur = new T.Quaternion();
  const _gMat = new T.Matrix4();

  // Free-flight state (supports 'cosmic', 'solar', 'earthGaia' domains)
  let freeDomain = 'cosmic';
  let lastFlightLesson = null;
  const freePos = new T.Vector3(0.53, 0.08, 0.28);
  const freeVel = new T.Vector3();
  const freeEuler = new T.Euler(-0.22, 0.0, 0, 'YXZ');
  let freeMul = 1.0;
  let freeHoldSec = 0.0;
  let freeBoostSmooth = 1.0;
  let freeBaseSmooth = -1.0;
  const resetFreeSpeed = (resetMul = true) => {
    if (resetMul) freeMul = 1.0;
    freeHoldSec = 0.0;
    freeBoostSmooth = 1.0;
    freeBaseSmooth = -1.0;
    hud.setFreeMul?.(freeMul);
  };
  let solarFovSmooth = 52;
  let moonLightDue=0, moonLightKey=null;
  function showDaylight(key) {
    if(mode!=='free'||freeDomain!=='solar'||freeGlide||!key||key!==solarFocus?.key||
       !solar?.showDaylight||!solar.getBodyWorldPos(key,_aim))return 0;
    _tmp.copy(_aim);
    const seconds=solar.showDaylight(key);
    if(!(seconds>0))return 0;
    const target=solar.getBodyWorldPos(key,_aim);
    if(target)freePos.add(_aim.sub(_tmp));
    _prevFreePos.copy(freePos);
    freeVel.set(0,0,0);
    lastSpeedKmS=0;
    moonLightDue=0;
    stage.request(2);
    return seconds;
  }
  const keys = { f: 0, b: 0, l: 0, r: 0, u: 0, d: 0, boost: 0 };
  const _fwd = new T.Vector3(), _right = new T.Vector3(), _up = new T.Vector3(0, 1, 0), _move = new T.Vector3(), _tmp = new T.Vector3();
  const _row = new Float64Array(10);
  const sampleOpening=createOpeningFlight();
  const _aim = new T.Vector3(), _dir = new T.Vector3();

  // Telemetry speed tracking (in km)
  let prevGalX = 0, prevGalY = 0, prevGalZ = 0, hasPrevGal = false;
  let lastSpeedKmS = 0;

  // Current 64-bit galactic camera position (for pin projection & picking)
  let curCamX = 0, curCamY = 0, curCamZ = 1;

  const _idQuat = new T.Quaternion();
  const _skyBlendQuat = new T.Quaternion();
  let lastSky = null;
  // The next frame has no past: the galaxy, the lens and the glare keep nothing of the frames before it.
  // Every jump of the camera or of the film clock and every saved picture comes through here. Call it
  // before the new time or pose is set, never after an await, so that no frame in between mixes two places.
  function forgetPast(frames = 6) {
    lens.cut();
    glare.cut();
    cosmic.cut();
    stage.announceCut?.(frames);
  }
  function mountScene(key, sceneObj, { veil: mountVeil = 1.0 } = {}) {
    // The Earth shot is a rigid reorientation of the same sky. The
    // scene may stay mounted when switching between Story and Explore.
    if (key === 'solar' || key === 'earthGaia') {
      const frame = mode === 'film' && docEdition === 'story' && solar?.storySky || GAL_TO_ECLIPTIC_QUAT;
      if (frame !== lastSky || key !== activeSceneKey) {
        sky.setDefaultFrame(key === 'earthGaia' && earthGaia?.frame
          ? _earthSkyFrame.multiplyQuaternions(earthGaia.frame, frame) : frame);
        lastSky = frame;
      }
    }
    if (!sceneObj || activeSceneKey === key) return;
    if (activeSceneKey !== null && mountVeil > 0.001) {
      transitionVeil = Math.max(transitionVeil, mountVeil);
      hud.setWarpVeil(transitionVeil);
    }
    // A stellar case can resume an arbitrary solar pose. Keep its assets.
    if (activeSceneKey === 'solar' || key === 'solar')
      solar?.setParked?.(key === 'cosmic' || key === 'earthGaia');
    if (activeSceneKey === 'hypotheses') hypotheses?.leave();
    if (activeSceneKey === 'earthGaia') earthGaia?.leave();
    if (activeSceneKey === 'cosmic') cosmic.leave();
    activeSceneKey = key;
    unsettle();
    if (key === 'cosmic') {
      cosmic.resetGalaxyReadings();
      // A stellar case can leave its shifted frustum behind. The scene aims before the frame renews it.
      camera.updateProjectionMatrix();
    }
    stage.scene = sceneObj;
    if (key !== 'solar' && key !== 'earthGaia') {
      lastSky = null;
      sky.setDefaultFrame(null);
    }
    sceneObj.add(sky.root);
    forgetPast(8);
  }

  // Words and credit for the frame on the canvas. They follow the scene and the
  // camera that drew it, never the next destination of a flight.
  function pictureCaption() {
    const film = mode === 'film' && findAct(time).act, distance = Math.hypot(curCamX, curCamY, curCamZ);
    const [scene, place] = activeSceneKey === 'solar' ? ['solar-system', 'Solar System, compressed scale']
      : activeSceneKey === 'earthGaia' ? ['earth-gaia-l2', 'Between Earth and L2, compressed scale']
      : activeSceneKey === 'hypotheses' ? ['star']
      : distance > HORIZON_RADIUS ? ['observable-universe', 'Observable Universe, compressed scale']
      : distance > 110 ? ['cosmic-web', 'Cosmic web, compressed scale']
      : distance > 12 ? ['local-group', 'Local Group'] : ['milky-way', 'Milky Way'];
    return captionOf(stage.scene, camera, { title: film?.title, place, slug: film?.id ?? scene,
      held: mode === 'free' && activeSceneKey === 'solar' ? solarFocus?.key : null });
  }
  // A star of the study, a black hole, Alpha Centauri or the Sun. All are drawn. The stars of Alpha Centauri credit Gaia themselves.
  function caseLayer() {
    if (!activeCaseObj) return null;
    const { id, publicId = id, shortName, isHome, isContext, source_id } = activeCaseObj, model = activeCaseModelOverride;
    const sun = isHome && bodyLayer('sun', !sunMissing(getGlobalStarFilter()), sunView(getGlobalStarFilter()));
    if (sun) return { ...sun, place: sun.name };
    const place = shortName && !isContext ? `${shortName} (${publicId})` : publicId;
    return { key: String(id).slice(0, 24), place, proof: starProof(activeCaseObj, isContext ? publicId : shortName || publicId, getGlobalStarFilter()), data: (source_id || !isContext) && GAIA, illustrated: place + (model ? ' as one model, ' + (MODEL_LABELS[model] || model) : '') };
  }
  sky.root.userData.shows = () => ({ far: true, data: 'NASA Goddard Scientific Visualization Studio',
    light: Math.max(...sky.root.children.map(({ visible, material }) => visible ? material?.uniforms?.uGain?.value ?? material?.color?.r ?? 0 : 0)),
    proof: skyProof(stage.scene === hypotheses?.scene && (activeCaseObj?.id === 'SGR_A' ? 'centre' : 'star')) });

  function findAct(t) {
    for (let i = narration.acts.length - 1; i >= 0; i--) {
      if (t >= narration.acts[i].start) return { act: narration.acts[i], index: i };
    }
    return { act: narration.acts[0], index: 0 };
  }

  function findCue(t) {
    // These two clips share a cut. Give the boundary to the new shot
    // and leave the short pause before Act 3 free of speech.
    const cues = getActiveCues();
    if (hasOuterFlight(t)) return cues.find(c => c.id === OUTWARD_LINE) ?? null;
    for (const c of cues) {
      if (c.id !== OUTWARD_LINE && t >= c.start && t <= c.end) return c;
    }
    return null;
  }

  function findNextCue(t, cur) {
    const cues = getActiveCues();
    if (cur) {
      const i = cues.indexOf(cur);
      if (i < 0) return null;
      if (cues[i + 1]) return cues[i + 1];
    }
    else for (const c of cues) {
      if (c.start > t) return c;
    }
    // After the last sentence of the Story comes the one that is spoken in Explore.
    return (cues === narration.cuesStory ? narration.handover : null) ?? null;
  }

  function getCaseById(id) {
    const raw = String(id || '').trim();
    const q = raw.toUpperCase();
    const cleaned = q.replace(/^GAIA\s*DR4\s+/i, '').trim();
    const hit = allStars.find(c =>
      c.source_id === raw ||
      c.source_id === cleaned ||
      c.id.toUpperCase() === q ||
      (c.alias && c.alias.toUpperCase() === q)
    );
    if (hit) return hit;
    if (q === 'SUN' || q === 'SOL' || q === 'THE SUN (SOL)') return SUN_LANDMARK;
    if (q === 'ALPHA_CEN' || q === 'ALPCEN' || q === 'ALPHA CENTAURI' || q === 'PROXIMA' || q === 'PROXIMA CENTAURI') return ALPHA_CEN_LANDMARK;
    if (q === 'SCALE_GIANTS' || q === 'GIANTS' || q === 'TOP 20 GIANTS') return SCALE_GIANTS_LANDMARK;
    if (q.startsWith('GIANT:')) {
      const gid = raw.slice(6).trim().toLowerCase();
      return { ...SCALE_GIANTS_LANDMARK, initialGiantId: gid };
    }
    return ESA_CONTEXT.find(l => l.id === q || (l.source_id && l.source_id === raw) || l.shortId.toUpperCase() === q) || null;
  }

  // Only a star that is drawn can be picked. A search by name finds every star.
  function getActivePickList() {
    if (cosmic.walkableEntries?.length) return cosmic.visibleWalkableEntries;
    return cosmic.catalog?.pickableIndices || cosmic.catalog?.highlightIndices || [];
  }

  function getHighlightEntry(id) {
    const cs = getCaseById(id);
    if (!cs) return null;
    if (cs.isContext) return { index: -1, caseObj: cs, x: cs.x, y: cs.y, z: cs.z, isContext: true };
    const list = cosmic.walkableEntries?.length ? cosmic.walkableEntries : getActivePickList();
    return list.find(h => h.caseObj.id === cs.id || (cs.source_id && h.caseObj.source_id === cs.source_id)) || null;
  }

  function setMode(next, opts = {}) {
    if (realGalaxiesVisible&&next!=='free')setSurveyMode(false);
    if(next!=='free'){
      freeStopReqId++;
      locatedStar=focusNebula=focusNeighbour=sightline=null;freeStopKey=null;
      chart.clear();chart.release();chartUI.dismiss();trail.length=0;
    }
    if(next!=='case'){openCaseReqId++;enteringStar=false;endStarFirst()}
    const seamless = !!opts?.seamless;
    lastFlightLesson = null;
    const changed = mode !== next;
    if (changed) unsettle(); // The next frame mounts another scene
    cancelPassage();
    motionYaw=null;
    hop = null;
    freeGlide = null;
    freeFollow = null;
    if (solarFocus) {
      if (solarFocus.key === 'sun' && getGlobalStarFilter() !== 'true') {
        setGlobalStarFilter('true');
        hud.syncStarFilter?.();
      }
      solarFocus = null;
      hud.hideSolarCard?.();
    }
    // setMode() is the single exit from every star stage (it always calls hud.hideCase()), so a narrowband
    // filter must never survive it: otherwise Corona/H-alpha leaks into Map, Free Flight and the Solar System
    // overview (occulted Sun next to Jupiter) while no filter bar is visible to switch it back.
    if (getGlobalStarFilter() !== 'true') {
      setGlobalStarFilter('true');
      hud.syncStarFilter?.();
    }
    finalePullSec = -1;
    if (changed) {
      if (!seamless) {
        forgetPast();
        transitionVeil = Math.max(transitionVeil, 1.0);
        hud.setWarpVeil(1.0);
      }
      activeAct6Id = null;
      activeAct6Morph = null;
      activeAct6MorphInit = false;
      activeCaseModelOverride = null;
    }
    if (next === 'film') {
      mode = 'film';
      caseFromFilm = false;
      activeCaseObj = null;
      preCaseReturn = null;
      hud.hideCase();
      // The film shows every kind of star.
      if (mapFilter !== 'all') { applyMapFilter('all'); hud.showStarKind?.('all'); }
      hud.setMode('film');
      // The last sentence of the film is spoken in Explore. Whoever goes back to the film meanwhile does not hear it there.
      if (audio.voiceKind === 'guide') audio.stopVoice();
      if (time >= duration - 0.1) rewind();
      hasPrevGal = false;
    } else if (next === 'free') {
      const prevStar = activeCaseObj;
      mode = 'free';
      isPaused = true;
      caseFromFilm = false;
      activeCaseObj = null;
      hud.hideCase();
      caseSubText = ''; caseSubCueId = null;
      hud.setCaseSubtitle('');
      hud.setMode('free');
      audio.stopVoice();
      // Capture current camera pose into free-flight (never copy hypothesis-stage coords as 50 kly cosmic units!)
      const wasInHyp = activeSceneKey === 'hypotheses';
      if (activeSceneKey === 'solar' && solar) {
        solar.enterExplore?.(camera);
        freeDomain = 'solar';
      }
      else if (activeSceneKey === 'earthGaia' && earthGaia) freeDomain = 'earthGaia';
      else freeDomain = 'cosmic';
      hud.setFreeDomain?.(freeDomain === 'cosmic' ? 'cosmic' : 'solar');
      if (wasInHyp && freeDomain === 'cosmic') {
        const entry = prevStar ? getHighlightEntry(prevStar.id) : null;
        if (entry && Number.isFinite(entry.x)) {
          freePos.set(entry.x + 0.045, entry.y + 0.025, entry.z + 0.065);
          camera.position.copy(freePos);
          camera.lookAt(entry.x, entry.y, entry.z);
          freeEuler.setFromQuaternion(camera.quaternion, 'YXZ');
          freeEuler.z = 0;
        } else {
          freePos.set(0.28, 0.72, 1.05);
          freeEuler.set(-0.56, 0.02, 0, 'YXZ');
        }
      } else {
        camera.updateMatrixWorld();
        freePos.copy(camera.position);
        freeEuler.setFromQuaternion(camera.quaternion, 'YXZ');
        freeEuler.z = 0;
      }
      freeVel.set(0, 0, 0);
      resetFreeSpeed(true);
      filmLook.yaw = 0;
      filmLook.pitch = 0;
      filmLook.tYaw = 0;
      filmLook.tPitch = 0;
      if (freeDomain === 'cosmic') {
        lastFilmAct5Key = null;
        // The kind of star that the visitor chose from the list stays, also after a visit to one of them.
        applyMapFilter(mapFilter);
        askForStars();
        void ensureZtfLightcurves?.();
      }
      if (opts.showTutorial) hud.showExploreIntro?.({ force: true });
    }
    stage.continuous = true;
    stage.request(2);
  }

  function capturePreCaseReturn() {
    if (mode === 'free') {
      preCaseReturn = {
        freeDomain,
        freePos: freePos.clone(),
        freeEuler: freeEuler.clone(),
        freeMul
      };
    }
  }

  // Switch between the views inside one stage, such as the stars of Alpha Centauri or the two scales
  // around Sagittarius A*. Zoom starts afresh in the new view.
  let stageFocusAt = -99;
  const heldThrough = { f: false, b: false }; // keys held through a dive count again after their release
  // Among the stars of Sagittarius A* the visitor can step back until all 25 are in the picture.
  const ORBITS_REACH = 1.6;
  // The closest zoom of the open view. Film and story keep theirs.
  const caseNear = () => !caseFromFilm && hypotheses?.getClosestZoom?.() || 0.48;
  // Move the zoom by a factor. It starts from the limit where a cover holds the camera further out for a while.
  // Every zoom by hand ends the automatic camera, however slow it is, or that would pull the visitor back out.
  const zoomCase = (factor, far) => {
    const near = caseNear();
    if (factor !== 1 && caseAutoTrack) { caseAutoTrack = false; hud.setPhaseTrackState?.(false); }
    caseOrbit.tZoom = clamp(Math.max(caseOrbit.tZoom, near) * factor, near, far);
  };
  const turnPace = () => mode === 'case' && !caseFromFilm && hypotheses?.getTurnPace?.() || 1;
  const caseReach = () => activeCaseObj?.id === 'SGR_A' && !caseFromFilm && hypotheses?.getStageFocus?.() === 'orbits' ? ORBITS_REACH : 1;
  function focusStage(mode) {
    const res = hypotheses?.setStageFocus?.(mode, { instant: reduced }) ?? null;
    if (!res) return res;
    rest.wake();
    caseOrbit.tZoom = 1.0;
    if (hypotheses.isStageMoving()) caseOrbit.zoom = 1.0; // the dive carries the zoom on
    caseAutoTrack = false;
    if (reduced) {
      // The new view appears at once behind the veil, so nothing may turn or zoom afterwards.
      forgetPast();
      caseOrbit.zoom = 1.0;
      if (res === 'orbits') caseOrbit.yaw = caseOrbit.tYaw = caseOrbit.pitch = caseOrbit.tPitch = 0;
    }
    if (activeCaseObj?.id === 'SGR_A') {
      stageFocusAt = simTime;
      if (reduced) transitionVeil = Math.max(transitionVeil, 0.96);
    } else hud.setAlphaCenFocus?.(res);
    return res;
  }
  // The system setting can change while the page is open. The view around the black hole follows at once.
  function setReducedMotion(less) {
    if (stage.disposed || less === reduced) return;
    reduced = lens.reducedMotion = less;
    if (less) {
      if (starArrival >= 0) caseOrbit.zoom = caseOrbit.tZoom;
      starArrival = dawn = -1; leaving = null;
      if (hop) { const { cs, model } = hop; hop = null; void openCaseDirect(cs, { initialModel: model }); }
    }
    if (less && mode === 'case' && !caseFromFilm && activeCaseObj?.id === 'SGR_A') {
      const view = hypotheses?.getStageFocus?.();
      if (hypotheses?.isStageMoving?.()) focusStage(view);
      else if (view === 'orbits') hypotheses.setStagePaused(true);
    }
    if (mode === 'case' && !caseFromFilm && activeCaseObj?.id === 'ALPHA_CEN') {
      // The orbits stop with the setting. After it they stand still until the visitor starts them again.
      const paused = less || hypotheses.isStagePaused();
      hypotheses.setStagePaused(paused);
      hud.setAlphaOrbitsPaused?.(paused);
    }
    rest.wake();
    stage.request(2);
  }
  const followSetting = event => setReducedMotion(event.matches);
  lessMotion.addEventListener?.('change', followSetting);
  stage.own({ dispose() { lessMotion.removeEventListener?.('change', followSetting); } });

  // From star to star the way leads through the field of stars: the picture draws back until the star is a point, the next one lights up beside it,
  // the view turns there, and it grows all the way.
  const HOP_AWAY = .6, HOP_SEC = 3;
  let hop = null, hopFocus = null;
  // The view opens a little in the middle of the way, where the flight is fastest.
  const hopWide = () => freeGlide?.hop ? 16 * Math.sin(Math.PI * clamp(freeGlide.elapsed / freeGlide.duration, 0, 1)) : 0;
  const canHop = cs => mode === 'case' && !caseFromFilm && !reduced && !hud.practising && activeSceneKey === 'hypotheses' && activeCaseObj && activeCaseObj.id !== cs.id &&
    [activeCaseObj, cs].every(star => !star.isContext && !star.isHome && getHighlightEntry(star.id));
  function startHop(cs, model) {
    hop = { cs, model, sec: 0, from: activeCaseObj.id, zoom: Math.max(.02, caseOrbit.zoom) };
    starArrival = -1; // it may still be on its way in
    document.body.classList.add('hopping');
    hopFocus = document.activeElement?.closest?.('.drawer-foot') ? document.activeElement : null;
    if (caseVoiceTimer) { clearTimeout(caseVoiceTimer); caseVoiceTimer = null; }
    audio.stopVoice();
    void ensureHypotheses(true);
    rest.wake();
  }
  /** One picture of the way out. The flight itself is the one that leads to every star. */
  function moveHop(sec) {
    if (mode === 'case') {
      hop.sec += sec;
      caseAutoTrack = false;
      // From right above the surface as well it ends as a point.
      caseOrbit.tZoom = caseOrbit.zoom = hop.zoom * (10 / hop.zoom) ** (Math.min(1, hop.sec / HOP_AWAY) ** 2);
      if (hop.sec < HOP_AWAY) return;
      const from = getHighlightEntry(activeCaseObj.id), to = getHighlightEntry(hop.cs.id), next = hop, spot = starSpot();
      leaveCase();
      hop = next; leaving = null;
      // The star keeps its place in the picture, and the next one stands beside it.
      flight_side.set(to.x - from.x, to.y - from.y, to.z - from.z).normalize().applyAxisAngle(UP, besideAngle());
      freePos.set(from.x, from.y, from.z).addScaledVector(flight_side, -starReach(from) * .29);
      camera.position.copy(freePos);
      camera.fov = 52; camera.updateProjectionMatrix();
      placeStar(from, spot);
      freeEuler.setFromQuaternion(camera.quaternion, 'YXZ'); freeEuler.z = 0;
      transitionVeil = 0; hud.setWarpVeil(0);
    } else if (mode !== 'free') hop = null;
    else if (activeSceneKey === 'cosmic') { const { cs, model } = hop; void goFreeStop('visit:' + cs.id, { model, hop: true, from: getHighlightEntry(hop.from) }); hop = null; }
  }

  // The way into a star is the same in Explore as in the Story: it lights up among the others and grows, the night falls over the map,
  // and the star itself comes out of the same point. The way out of it is the same backwards.
  // dawn: the seconds since the way through the Sun has reached the Solar System or the Earth, -1 at any other time.
  // landing: what stands behind the point until it has loaded. It ends with the visit that asked for it.
  let starArrival = -1, landing = null, landingVisit = 0, leaving = null, dawn = -1;
  const SUN_POINT = { x: SOLAR_X, y: SOLAR_Y, z: SOLAR_Z, caseObj: { id: 'THE_SUN_AS_A_POINT', bp_rp: .82 } };
  const ORIGIN = new T.Vector3(), GLOW_OF_THE_HOLE = [1, .74, .46];
  /** Where the star of the open scene stands in the picture, -1 to 1. */
  function starSpot() { _tmp.set(0, 0, 0).project(camera); return { x: clamp(_tmp.x, -.8, .8), y: clamp(_tmp.y, -.8, .8) }; }
  /** Turns the camera until a place of the map stands at this spot of the picture. */
  function placeStar(place, spot) {
    const high = Math.tan(fitVerticalFov(camera.fov, camera.aspect) * Math.PI / 360);
    camera.up.set(0, 1, 0);
    camera.lookAt(place.x, place.y, place.z);
    camera.rotateY(Math.atan(spot.x * high * camera.aspect)); camera.rotateX(-Math.atan(spot.y * high));
  }
  function drawPassage(sec) {
    const goal = freeGlide?.inspect ?? (freeGlide?.into ? SUN_POINT : enteringStar || landing === SUN_POINT ? landing : null);
    if (leaving && (leaving.sec += sec) > 1.8) leaving = null;
    if (goal) {
      const glide = freeGlide, u = glide ? clamp(glide.elapsed / glide.duration, 0, 1) : 1, rest = glide ? glide.duration - glide.elapsed : 0, hole = goal.caseObj.id === 'SGR_A', left = glide?.hopFrom ?? leaving?.star;
      // Close to the centre of the Milky Way there is only a plain glow, so the night falls earlier there.
      leadOn(cosmic.scene, .94 * Math.max(1 - smooth(.06, hole ? 2.2 : .9, rest), left ? 1 - smooth(0, .7, glide?.elapsed ?? leaving?.sec ?? 1) : 0),
        left ? [left, starColour(left.caseObj), lerp(.007, .022, Math.exp(-9 * u)), 1 - smooth(.3, .5, u)] : null,
        [goal, hole ? GLOW_OF_THE_HOLE : starColour(goal.caseObj), lerp(.007, .022, u * u) + .006 * Math.exp(-(((u - .17) / .055) ** 2)), smooth(.06, .2, u)]);
    } else if (leaving) {
      leadOn(cosmic.scene, .94 * (1 - smooth(0, .8, leaving.sec)), [leaving.star, starColour(leaving.star.caseObj), lerp(.009, .022, Math.exp(-3 * leaving.sec)), 1 - smooth(.7, 1.8, leaving.sec)]);
    }
  }
  /** The night ends as well when the scene behind a point has not come, or when the visitor stays. */
  function landed(goal = landing) {
    if (!goal || landing !== goal) return;
    landing = null;
    rest.wake(); stage.request(3);
  }
  /** Out of the point that was the Sun into the Solar System or to the Earth. */
  function drawDawn(sec, scene, sun) {
    if (dawn < 0) return;
    dawn += sec;
    const dim = .94 * (1 - smooth(0, .9, dawn));
    if (dim > .002) leadOn(scene, dim, [sun, SUN_COLOUR, .022, sun ? smooth(0, .5, dim) : smooth(.55, .9, dim)]); else dawn = -1; // the point is the Sun, never the Earth
  }
  /** The free part of the picture, which begins in the middle while something arrives. */
  function movingIn(area) {
    if (starArrival < 0 || !area) return area;
    const q = smooth(0, 1.3, starArrival);
    return { ...area, x: lerp(.5, area.x, q), y: lerp(.5, area.y, q) };
  }
  /** The star comes out of its point in the middle of the picture and moves to its place beside the panel. */
  function drawArrival() {
    if (starArrival < 0) return;
    const own = !activeCaseObj.isContext, dim = .94 * (1 - smooth(0, .65, starArrival));
    if (own) {
      const spot = starSpot(), lens = camera.projectionMatrix.elements, wide = 1 / lens[0], high = 1 / lens[5], q = smooth(0, 1.3, starArrival);
      camera.rotateY(Math.atan(spot.x * q * wide) - Math.atan(spot.x * wide));
      camera.rotateX(Math.atan(spot.y * high) - Math.atan(spot.y * q * high));
      camera.updateMatrixWorld();
    }
    if (dim > .002) leadOn(hypotheses.scene, dim, [own ? ORIGIN : null, activeCaseObj.id === 'SGR_A' ? GLOW_OF_THE_HOLE : starColour(activeCaseObj), .022, smooth(.25, .8, dim)]);
  }

  /** Leaves a star and returns to the free flight, in its own neighbourhood. */
  function leaveCase(cs = activeCaseObj, { flyPast = false } = {}) {
    const h = cs ? getHighlightEntry(cs.id) : null;
    // A star inspected from the film, a bookmark or the welcome screen
    // has no chart orbit to resume. Back out at its real position in Explore.
    const ret = preCaseReturn || {freeDomain:'cosmic',
      freePos:new T.Vector3(SOLAR_X,SOLAR_Y,SOLAR_Z),freeEuler:freeEuler.clone(),freeMul:1};
    preCaseReturn = null;
    caseFlyPastTimer = 0;
    forgetPast();

    setMode('free');
    freeDomain = ret.freeDomain || 'cosmic';
    freePos.copy(ret.freePos);
    freeEuler.copy(ret.freeEuler);
    freeMul = clamp(ret.freeMul || 1.0, 0.25, 4.0);
    freeVel.setScalar(0);
    resetFreeSpeed(false);
    focusNebula=focusNeighbour=null;
    locatedStar=null;
    if(h && Number.isFinite(h.x+h.y+h.z)){
      // The exit belongs to the star being inspected, including a different
      // star chosen via Next, not the camera from which the trip began.
      freeDomain='cosmic';
      // Stepping back from the central black hole by a star's distance
      // would leave the visitor inside the bulge, in a plain glow.
      const centre=h.caseObj.id==='SGR_A';
      const approach=starApproach(h,centre?_tmp.set(...BAR_VIEW):
        ret.freeDomain==='cosmic'?ret.freePos:_tmp.set(SOLAR_X,SOLAR_Y,SOLAR_Z));
      const step=centre?Math.hypot(...BAR_VIEW):starReach(h);
      freePos.set(h.x,h.y,h.z).addScaledVector(approach,flyPast&&!centre?-step:step);
      freeEuler.set(-Math.asin(clamp(approach.y,-1,1)),Math.atan2(approach.x,approach.z),0,'YXZ');
      if(!flyPast)stepBeside(freePos,_aim.set(h.x,h.y,h.z));
      if(!h.caseObj.isContext)locatedStar=h;
      hud.setFreeDomain?.('cosmic');
      freeStopKey=locatedStar?'located':centre?'galaxy_bar':'sun_gal';
      hud.setActiveFreeStop?.(freeStopKey);
    }else hud.setFreeDomain?.(freeDomain==='cosmic'?'cosmic':'solar');
    camera.position.copy(freePos);
    camera.quaternion.setFromEuler(freeEuler);
    // Whoever has flown out sees the star as a point already. A click leaves from close by.
    leaving = h && !reduced && !h.caseObj.isContext ? { star: h, sec: 0 } : null;
    transitionVeil = leaving ? caseOrbit.zoom > 1.9 ? 0 : .6 : .86;
    reenterCooldown = 1.9;
    lastWheelDir = 1;
    if (focusSfxTimer) { clearTimeout(focusSfxTimer); focusSfxTimer = null; }
    if (caseVoiceTimer) { clearTimeout(caseVoiceTimer); caseVoiceTimer = null; }
    audio.playSfx('warpOut');
  }

  let openCaseReqId = 0;
  let freeStopReqId = 0;
  async function openCaseDirect(caseObj, { fromFilm = false, arriveZoom = 1, delayFocusMs = 0, initialModel = null, arrival = null, fromPoint = false } = {}) {
    if (!caseObj) return;
    hop = null;
    if(!fromFilm){freeStopReqId++;chart.cancel()}
    if(fromPoint)landingVisit=freeStopReqId;
    if (fromFilm && getGlobalStarFilter() !== 'true') {
      setGlobalStarFilter('true');
      hud.syncStarFilter?.();
    }
    const reqId = ++openCaseReqId;
    // The curve of this star has not run yet, whatever the star before has shown.
    casePlayed = 0;
    // Entering our own Sun from the Galaxy jumps straight into Solar System Free Flight right beside the SDO/HMI Sun!
    if (caseObj.isHome && !fromFilm) {
      if (focusSfxTimer) { clearTimeout(focusSfxTimer); focusSfxTimer = null; }
      if (caseVoiceTimer) { clearTimeout(caseVoiceTimer); caseVoiceTimer = null; }
      audio.playSfx?.('focus');
      await goFreeStop('sun');
      return;
    }
    const prevId = activeCaseObj?.id;
    if(!arrival)cancelPassage();
    freeGlide = null;
    freeFollow = null;
    if (solarFocus) {
      if (solarFocus.key === 'sun' && getGlobalStarFilter() !== 'true') {
        setGlobalStarFilter('true');
        hud.syncStarFilter?.();
      }
      solarFocus = null;
      hud.hideSolarCard?.();
    }
    if (focusSfxTimer) { clearTimeout(focusSfxTimer); focusSfxTimer = null; }
    if (caseVoiceTimer) { clearTimeout(caseVoiceTimer); caseVoiceTimer = null; }
    if (!fromFilm) {
      const ccPre = narration.caseCues?.[caseObj.id];
      if (ccPre) audio.preloadCue(ccPre);
    }
    enteringStar = true;
    const hyp = await ensureHypotheses(!fromFilm);
    enteringStar = false;
    if (reqId !== openCaseReqId) return;
    if (!hyp) { if (!fromFilm) missed(); return; }
    rest.wake();
    stage.request(2);
    if (!fromFilm && prevId !== caseObj.id) forgetPast();
    activeCaseObj = caseObj;
    // The open question belongs to one star. Another case or the film never starts bare.
    if (fromFilm || prevId !== caseObj.id) caseBare = false;
    // A star with a report opens on its most likely cause, so that the picture shows at once what may be happening. Not while its question is still open.
    if (caseBare) initialModel = null;
    else if (!fromFilm) initialModel ??= firstCause(caseObj);
    activeCaseModelOverride = initialModel || null;
    caseFromFilm = fromFilm;
    mode = fromFilm ? 'film' : 'case';
    if (!caseObj.isContext) {
      const sid = String(caseObj.source_id || caseObj.id);
      if (!getRealLc(caseObj)) void ensureLightcurve?.(sid);
      if (caseObj.hasZtfOverlay) void ensureZtfLightcurves?.();
    }
    refreshExample(hyp,caseObj);
    caseOrbit.yaw = caseOrbit.tYaw = 0;
    caseOrbit.pitch = caseOrbit.tPitch = 0;
    caseOrbit.zoom = arriveZoom;
    caseOrbit.tZoom = 1;
    starArrival = fromPoint && !reduced ? 0 : -1; landing = leaving = null;
    caseAutoTrack = true;
    caseFlyPastTimer = 0;
    if (!fromFilm && !fromPoint && (arriveZoom > 1.05 || (prevId && prevId !== caseObj.id) || activeSceneKey !== 'hypotheses')) {
      transitionVeil = Math.max(transitionVeil, .96);
      hud.setWarpVeil(transitionVeil);
    }
    orbitHintTimer = 0;
    const h = getHighlightEntry(caseObj.id);
    hud.showCase(caseObj, { fromFilm });
    if (initialModel) hud.setModelOverrideState?.(initialModel, { fromFilm });
    const [w0, w1] = hud.getLcWindow(caseObj);
    const real = getRealLc(caseObj);
    const landDay = getLandingDay(caseObj, real);
    casePhase = clamp((landDay - w0) / Math.max(1, w1 - w0), 0.002, 0.998);
    // An event is told from its beginning. Everything else opens on the dip.
    if (!fromFilm && EVENTS.has(activeCaseModelOverride)) casePhase = eventStart(casePhase);
    // Decouple interactive star playback from the documentary's pause flag so stars & morphed hypotheses
    // smoothly begin animating after a brief landing pause (instead of staying frozen).
    casePhasePlaying = true;
    casePauseHold = fromFilm ? 0 : 1.65;
    casePhaseSnap = true;
    caseLastEventIdx = -1;
    caseFoldPhase = 0.5;
    caseFluxInit = false;
    caseLoopWrapped = false;
    caseEvMagSmooth = 0;
    hud.setPhasePlayLabel(casePhasePlaying);
    hud.setPhaseTrackState?.(caseAutoTrack);
    hud.setMode(fromFilm ? 'film' : 'case', { inCase: true, fromFilm });
    if (!fromFilm) {
      // The same star chosen again while its question is open stays without its narration.
      const cc = caseBare ? null : narration.caseCues?.[caseObj.id];
      // The panel tells the same story in writing, so the words of a find stand below only while they are spoken.
      const words = cc?.lines ? '' : cc?.subtitle || (!caseBare && caseObj.narration) || '';
      const tell = () => {
        if (mode !== 'case' || activeCaseObj?.id !== caseObj.id) return;
        caseSubText = words;
        caseSubCueId = cc?.id || null;
        caseSubStart = simTime;
        hud.setCaseSubtitle(caseSubText, 0);
        if (cc) audio.playCueVoice(cc, 0, 'case');
      };
      caseSubText = '';
      caseSubCueId = null;
      hud.setCaseSubtitle('');
      const targetId = caseObj.id;
      if (prevId !== targetId) {
        starFirst = 0;
        tellStar = tell;
        hud.setStarFirst?.(true);
      } else if (starFirst >= 0) tellStar = tell;
      else caseVoiceTimer = setTimeout(() => {
        caseVoiceTimer = null;
        if (mode === 'case' && activeCaseObj?.id === targetId) tell();
      }, 420);
      // The story of the star before must not go on here.
      if ((!cc || prevId !== targetId) && (audio.voiceKind === 'case' || audio.pendingCaseCue)) audio.stopVoice();
      // Neither must the last sentence of the film.
      if (audio.voiceKind === 'guide' && audio.activeCueId === narration.handover?.id) audio.stopVoice();
      if(arrival){
        // Keep the mixer in interactive mode. Do not layer a second focus
        // chime over a flight or a recording about to start.
        if(!cc||!audio.voiceEnabled)audio.arrive?.(arrival,1);
        else audio.cancelArrival?.();
      }else if (delayFocusMs > 0) {
        focusSfxTimer = setTimeout(() => {
          focusSfxTimer = null;
          if (mode === 'case' && activeCaseObj?.id === targetId) audio.playSfx('focus');
        }, delayFocusMs);
      } else {
        audio.playSfx('focus');
      }
    }
  }

  const SURVEY_PINS = new Set(['CL_VIRGO','CL_NGC6505']);
  const COSMIC_GAL_SET = new Set(['LMC', 'SMC', 'M31', 'M33']);
  const COSMIC_STOPS = new Set(['discover','study','observable','web','virgo','local_group','lmc','galaxy','sun_gal',
    'sky_direction','galaxy_face','galaxy_edge','galaxy_bar','galaxy_arm','solar_sky','virgo_core','cmb']);
  const SURVEY_STOPS = new Set(['web','virgo','virgo_core',...SURVEY_PINS]);
  // Each visit to the map of the stars asks again for a catalogue that is missing.
  function askForStars() {
    void cosmic.retryCatalog?.().then(here => hud.showDataState?.(!here));
  }
  // The switch and the badge follow the scene, whoever asked for a file and whenever it arrives.
  const starSetsListeners=[],closeStars=allStars.filter(s=>!s.is_benchmark_only).length;
  cosmic.onStarSets=tellStarSets;
  function tellStarSets(){
    const s=cosmic.starSets;
    hud.showDataState?.(cosmic.catalog?.mode==='preview');
    for(const f of starSetsListeners)f({visible:!!starSetsShown,short:starSetsShown==='short',choice:s.choice,status:s.status,count:s.count,placed:s.placed,closer:closeStars,near:!s.away,galaxies:starSetsBehind,kind:shownKind});
  }
  /** '' hides the switch, 'full' shows it, 'short' leaves one line with number and rule beside real stars. */
  function showStarSets(how){
    const behind=!!cosmic.galaxiesDrawn;
    if(how===starSetsShown&&cosmic.starSets.away===starSetsAway&&behind===starSetsBehind)return;
    starSetsShown=how;starSetsAway=cosmic.starSets.away;starSetsBehind=behind;tellStarSets();
  }
  function chooseStars(id){
    // Another set of stars holds every kind, so one kind alone ends here.
    if(mapFilter!=='all'){userStars=id;applyMapFilter('all');hud.showStarKind?.('all');return;}
    cosmic.starSets.choose(id);
    stage.request(2);
  }
  // All 46,337 checked stars have a measured direction. They are together only on the sky of the Sun.
  function lookFromSun(){if(mode==='free')void goFreeStop('solar_sky');}
  function setSurveyMode(on) {
    realGalaxiesVisible=!!on;
    if(on)chart.aim?.update(false);
    if(!on&&!chart.current&&!chart.waiting)chart.clear();
    if(on&&(chart.current||chart.waiting)){
      stopHere();chart.clear();freeStopKey='web';
      hud.setActiveFreeStop?.('web');
    }
    cosmic.setState({realGalaxiesVisible:realGalaxiesVisible&&mode==='free'&&freeDomain==='cosmic'});
    hud.setSurveyState?.(realGalaxiesVisible);
    stage.request(2);
    return realGalaxiesVisible;
  }
  /** model: the explanation that the scene opens with, instead of the most likely one. */
  function warpToCase(id, instant = false, model = null) {
    if (typeof id === 'string' && (id.startsWith('CL_') || id.startsWith('GIANT_POS_'))) {
      void goFreeStop(id);
      return;
    }
    const cs = getCaseById(id);
    if (!cs) return;
    // A destination that is still loading must not pull the visitor away from this choice.
    freeStopReqId++;
    if (cs.isContext && cs.kind === 'galaxy') {
      if (COSMIC_GAL_SET.has(cs.id)) void goFreeStop(cs.id);
      return;
    }
    if (cs.nonClickable) return;
    if (cs.isContext && cs.kind === 'nebula') {
      void goFreeStop('nebula:'+cs.id,{instant});
      return;
    }
    if (mode!=='case'&&cs.isHome){void goFreeStop('sun',{instant});return}
    if (getHighlightEntry(cs.id)) showItsKind(cs);
    if (mode!=='case' && (!cs.isContext||cs.isAlphaCen||cs.kind==='black-hole') && !cs.isScaleGiants && getHighlightEntry(cs.id)) {
      void goFreeStop('visit:'+cs.id,{instant,model});
      return;
    }
    if (instant && canHop(cs)) { startHop(cs, model); return; }
    if (mode === 'free') capturePreCaseReturn();
    void openCaseDirect(cs, { fromFilm: false, initialModel: model });
  }

  onStarFilterChange((fMode) => {
    hud.syncStarFilter?.();
    if (solarFocus && solarFocus.key === 'sun') {
      if (fMode === 'coronagraph') {
        if (!solarFocus.preCorDist) solarFocus.preCorDist = solarFocus.tDist;
        solarFocus.tDist = clamp(Math.max(solarFocus.tDist, solarFocus.worldR * 6.4), solarFocus.minDist, solarFocus.maxDist);
      } else if (solarFocus.preCorDist) {
        solarFocus.tDist = clamp(solarFocus.preCorDist, solarFocus.minDist, solarFocus.maxDist);
        solarFocus.preCorDist = 0;
      }
    }
  });

  // Play at the end of the film starts it again.
  function rewind() {
    forgetPast();
    time = 0;
  }
  async function seek(t, playAfter = null) {
    cancelPassage();
    endStarFirst();
    const targetTime = clamp(t, 0, duration);
    const jumpSeconds = Math.abs(targetTime - time);
    const sameFilmSpot = mode === 'film' && !activeCaseObj && jumpSeconds < .01;
    if (getGlobalStarFilter() !== 'true') {
      setGlobalStarFilter('true');
      hud.syncStarFilter?.();
    }
    // The scenes below can take seconds to load, and the film is drawn at the new time meanwhile.
    const there = sameFilmSpot && targetTime === time;
    if (!there) forgetPast();
    time = targetTime;
    filmTimeScaleSmooth = 1.0;
    act1SyncOffset = 0.0;
    solarSyncOffset = 0.0;
    openCaseReqId++;
    freeStopReqId++;
    chart.clear();chart.release();chartUI.dismiss();trail.length=0;
    freeGlide = null;
    freeFollow = null;
    if (solarFocus) {
      if (solarFocus.key === 'sun' && getGlobalStarFilter() !== 'true') {
        setGlobalStarFilter('true');
        hud.syncStarFilter?.();
      }
      solarFocus = null;
      hud.hideSolarCard?.();
    }
    // At the end the clock stands while the camera pulls out. A step forwards must not start that again.
    if (!there) finalePullSec = -1;
    activeAct6Id = null;
    activeAct6Morph = null;
    activeAct6MorphInit = false;
    activeCaseModelOverride = null;
    if (playAfter === true) isPaused = false;
    else if (playAfter === false) isPaused = true;
    if (mode !== 'film') {
      // Neither the survey nor one chosen kind of star follows the visitor from Explore into the film.
      if (realGalaxiesVisible) setSurveyMode(false);
      mode = 'film';
      if (mapFilter !== 'all') { applyMapFilter('all'); hud.showStarKind?.('all'); }
      hop = null;
      caseFromFilm = false;
      activeCaseObj = null;
      preCaseReturn = null;
      hud.hideCase();
      hud.setMode('film');
      if (audio.voiceKind === 'guide') audio.stopVoice(); // at once, not after the next scene has loaded
    }
    if (jumpSeconds > 1.5) {
      transitionVeil = Math.max(transitionVeil, 0.48);
      hud.setWarpVeil(transitionVeil);
    }
    // Pre-ensure required scene if user scrubs directly there
    if (docEdition === 'story') await storyPlace(time, true);
    else if (usesSolar(time) && !solar) await ensureSolar(true);
    else if (time >= 44 && time < 70 && !earthGaia) await ensureEarthGaia(true);
    else if (time >= 194 && time < 242 && !hypotheses) await ensureHypotheses(true);
    hasPrevGal = false;
    casePhaseSnap = true;
    if (!sameFilmSpot) {
      lensSnap = true;
      audio.notifySeek?.();
      audio.stopVoice();
    }
    hud.updateTelemetry({ speedKmS: 0, snap: true });
    stage.request(2);
  }

  function clearSolarFocus({ hideCard = true } = {}) {
    if (solarFocus) {
      if (solarFocus.key === 'sun' && getGlobalStarFilter() !== 'true') {
        setGlobalStarFilter('true');
        hud.syncStarFilter?.();
      }
      freeEuler.setFromQuaternion(camera.quaternion, 'YXZ');
      freeEuler.z = 0;
    }
    solarFocus = null;
    freeFollow = null;
    if (hideCard) hud.hideSolarCard?.();
  }

  // The card names the evidence only for images and models that have arrived.
  function pictureState(key) {
    // The measured map of a neighbour galaxy stands where the images of a planet stand.
    if (Object.hasOwn(NEIGHBOUR_MAPS, key)) return { awaited: 'loading', painted: 'failed' }[cosmic?.neighbourPart?.(key)] ?? 'ready';
    return (key === 'earth' || key === 'gaia' ? earthGaia : solar)?.getImageState(key);
  }

  function enterSolarFocusFromPose(key) {
    if (!solar || freeDomain !== 'solar' || !key || key === 'solar' || key === 'overview') return;
    const wp = solar.getBodyWorldPos?.(key, _aim);
    const meta = solar.getBodyMeta?.(key);
    if (!wp || !meta) return;
    _tmp.subVectors(freePos, wp);
    const rawDist = _tmp.length();
    const dist = clamp(rawDist > 1e-4 ? rawDist : meta.worldR * 3.4, meta.minDist, meta.maxDist);
    const az = rawDist > 1e-4 ? Math.atan2(_tmp.x, _tmp.z) : 0;
    const el = rawDist > 1e-4 ? clamp(Math.asin(clamp(_tmp.y / rawDist, -1, 1)), -1.46, 1.46) : 0.22;
    solarFocus = {
      key: meta.key || key,
      az, el, dist,
      tAz: az, tEl: el, tDist: dist,
      worldR: meta.worldR,
      minDist: meta.minDist,
      maxDist: meta.maxDist,
      isMoving: !!meta.isMoving
    };
    freeFollow = null;
    freeVel.set(0, 0, 0);
    hud.showSolarCard?.(solarFocus.key, { orbitsPaused: !!solar.orbitsPaused, image: pictureState(solarFocus.key) });
  }

  // A return view records the actual pose, not just the destination name.
  // Panning before a visit and stopping a flight therefore remain reversible.
  const trail=[];
  const chart=cosmic.chart;
  const chartAim=chart.aim;
  let movingCloser=false;
  function refreshApproach(){
    if(!stage.disposed){rest.wake();stage.request(3)}
  }
  const makeNucleusProbe=scene=>createNucleusRehearsal({
    stage,scene,parallel:caps.parallelCompile,
    target:passTarget,compile:compileChunkForcedVisible,draw:drawSlice
  });
  const rehearseNucleus=makeNucleusProbe(cosmic.scene);
  function prepareLensInFlight(source,flight,pending){
    if(!rehearseNucleus||!flight||source?.kind!=='black-hole')return;
    const live=()=>!stage.disposed&&!stage.lost&&activeSceneKey!=='hypotheses'&&
      flight===freeGlide;
    void rehearseBlackHoleApproach(pending,live,renderer,makeNucleusProbe);
  }
  // Explicit, one-off centring. The user keeps the same position,
  // speed setting and choice of direction after this turn.
  function centreGalaxy(row){
    if(mode!=='free'||freeDomain!=='cosmic'||freeGlide||chart.waiting||!row)return false;
    const turn=planFlight(freePos,freeEuler,freePos,row);
    if(!(turn.a.r>1e-10))return false;
    if(chart.current&&chart.current.record.id!==row.id){
      chart.clear();freeStopKey='web';
    }
    if(chartAim.current&&chartAim.current.record.id!==row.id)chartAim.update(false);
    freeVel.setScalar(0);freeBaseSmooth=-1;
    const angle=Math.hypot(turn.turn,turn.tilt);
    if(reduced||angle<.005||keys.f||keys.b||keys.l||keys.r||keys.u||keys.d){
      if(angle>=.005)forgetPast();
      sampleFlight(turn,1,freePos,freeEuler);
    }else{
      turn.duration=.16+angle*.65;
      freeGlide=turn;
    }
    refreshApproach();
    return true;
  }
  const chartUI=createChartControls({chart,canvas,centre:centreGalaxy,covered:hud.coversCaption,
    visit:(id,pose)=>goFreeStop(id,{pose}),back:previousView,stop:stopHere});
  function rememberView(){
    const snapshot={
      pos:freePos.clone(),angles:freeEuler.clone(),speed:freeMul,key:chart.current?.record.id??freeStopKey,
      survey:realGalaxiesVisible,record:chart.current?.record||null,
      locatedStar,focusNebula,focusNeighbour,sightline
    };
    const last=trail.at(-1);
    if(last&&last.pos.equals(snapshot.pos)&&last.angles.equals(snapshot.angles)&&
      last.key===snapshot.key&&last.survey===snapshot.survey)return last;
    trail.push(snapshot);
    if(trail.length>12)trail.shift();
    return snapshot;
  }
  function restoreView(item,prepared){
    chartUI.forgetTap();
    if(trail.at(-1)===item)trail.pop();
    freePos.copy(item.pos);
    freeEuler.copy(item.angles);
    freeVel.setScalar(0);
    freeMul=item.speed;resetFreeSpeed(false);
    freeStopKey=item.key;
    locatedStar=item.locatedStar;focusNebula=item.focusNebula;
    if(locatedStar)showItsKind(locatedStar.caseObj);
    focusNeighbour=item.focusNeighbour;sightline=item.sightline;
    if(item.record)chart.select(item.record,prepared);else chart.clear();
    setSurveyMode(item.survey);
    hud.hideSolarCard?.();
    const card=freeStopKey?.startsWith('CL_')||freeStopKey?.startsWith('GIANT_POS_');
    if(card)hud.showSolarCard?.(freeStopKey,{isOrbit:false});
    hud.setActiveFreeStop?.(item.record?'web':item.key||'galaxy');
    camera.position.copy(freePos);camera.quaternion.setFromEuler(freeEuler);
    stage.request(3);
  }
  // Keep the departing volume until the distant point is the better
  // representation. Reuse its buffers when crossing to another source.
  function transfer(flight,from,to){
    if(from&&from!==to&&(flight?.bridge||flight?.swapAt!=null)){
      flight.handover={from,to};
    }else if(to)chart.select(to.record,to);
    else if(from)chart.clear();
  }
  function advanceTransfer(flight,u){
    const step=flight.handover;
    if(!step)return;
    const {from,to}=step;
    if(to){
      if(flight.elapsed<flight.swapAt)return;
      chart.select(to.record,to);
    }else{
      const distance=freePos.distanceTo(from.centre)/from.radius;
      if(u<1&&distance<1.38*dimensions.y*.5*camera.projectionMatrix.elements[5])return;
      chart.clear();
    }
    flight.handover=null;
  }
  async function previousView(){return travel(travelBack)}
  async function travelBack(){
    const item=trail.at(-1);
    if(!item||mode!=='free'||freeDomain!=='cosmic'||freeGlide)return false;
    const serial=++freeStopReqId;
    // Keep the departing volume until the return flight can hand it back
    // to the survey point. No second volume or worker is needed.
    const manual=chartAim.model;
    if(course)releaseCourse();
    if(manual)await chart.prepare(manual.record);
    else chart.cancel();
    if(serial!==freeStopReqId||stage.disposed)return false;
    const prepared=item.record?await chart.prepare(item.record,rehearseNucleus):null;
    if(serial!==freeStopReqId||stage.disposed||item.record&&!prepared)return false;
    rest.wake();stage.request(3);
    cancelPassage();
    freeVel.setScalar(0);
    if(reduced||freePos.distanceToSquared(item.pos)<1e-22){
      forgetPast();
      restoreView(item,prepared);return true;
    }
    const from=chart.current;
    const focus=prepared?.centre||item.focusNeighbour?.centre||item.locatedStar||
      (item.key==='sun_gal'||item.key==='solar_sky'?_aim.set(SOLAR_X,SOLAR_Y,SOLAR_Z):_aim.set(0,0,0));
    const flight=planChartFlight(freePos,freeEuler,item.pos,focus,from,prepared,item.angles);
    transfer(flight,from,prepared);
    flight.returnView=item;
    freeGlide=flight;
    return true;
  }
  function stopHere(){
    if(mode!=='free'||(!freeGlide&&!chart.waiting))return false;
    cancelPassage();
    const retained=freeGlide?.handover?.from||chart.current;
    freeStopReqId++;
    chart.cancel();
    freeGlide=null;
    freeVel.set(0,0,0);
    motionYaw=null;
    if(retained){
      freeStopKey=retained.record.id;
      locatedStar=focusNebula=focusNeighbour=sightline=null;
      hud.hideSolarCard?.();hud.hideNebulaCard?.();hud.setActiveFreeStop?.('web');
    }else if(!chart.current){
      if(freeDomain==='solar')clearSolarFocus();
      hud.hideSolarCard?.();hud.hideNebulaCard?.();
      freeStopKey=null;locatedStar=focusNebula=focusNeighbour=sightline=null;
      hud.setActiveFreeStop?.(freeDomain==='solar'?'solar':freePos.length()>65?'web':'galaxy');
    }
    rest.wake();stage.request(3);
    return true;
  }
  // A point chosen on the screen defines one straight line in space.
  // Never pick a replacement underneath a moving field or turn the
  // direction of travel as the camera eases towards that line.
  let course=null,webFlightOn=false,forwardHeld=false,pinHover='';
  let skyX=NaN,skyY=NaN,overStar=false,lastZoom=-Infinity,homeAt=-Infinity;
  const bearing=new T.Vector3();
  function courseDistance(c){
    return bearing.subVectors(c.centre,freePos).dot(c.ray);
  }
  function releaseCourse(){
    if(!course)return;
    if(course.target?.approaching)chartAim.releaseRay();
    course=null;
  }
  // One camera line survives both the visible field and the sparse web
  // on the far side. Do not select a second source during the same stroke.
  function exitScale(target,size){
    return Math.max(3*size,Math.min(7.5,Math.max(.25,target.centre.length()*.065)));
  }
  function leaveSelected(x,y){
    const target=chart.current;
    if(!target||!chart.stats.weight||!chartAim.follow)return null;
    const ray=new T.Vector3(0,0,-1).applyEuler(freeEuler);
    const along=bearing.subVectors(target.centre,freePos).dot(ray);
    const centre=freePos.clone().addScaledVector(ray,along);
    const core=target.radius*(target.record.nucleus?.00195:1);
    const size=Math.max(core,centre.distanceTo(target.centre));
    const focal=stage.height*.5*camera.projectionMatrix.elements[5];
    const distance=Math.max(16,1.42*focal*target.radius,along*1.25);
    const origin=centre.clone().addScaledVector(ray,-distance);
    const c={target,ray,origin,distance,size,centre,exit:exitScale(target,size),
      yaw:freeEuler.y,pitch:freeEuler.x,turn:0,tilt:0,angle:0,span:1,
      phase:0,back:false,home:false,x,y,selected:true};
    if(!chartAim.follow(c,camera))return null;
    freeVel.setScalar(0);freeBaseSmooth=-1;freeStopKey='web';
    homeAt=-Infinity;
    return course=c;
  }
  function takeCourse(x,y,touch=false,pin='',key=false){
    if(mode!=='free'||freeDomain!=='cosmic'||activeSceneKey!=='cosmic'||realGalaxiesVisible||
       freeGlide||chart.waiting||keys.l||keys.r||keys.u||keys.d)return null;
    if(course&&!course.home)return course;
    if(chart.current)return leaveSelected(x,y);
    if(keys.b||key&&chartAim.model&&!chartAim.current?.approaching)return null;
    const w=Math.round(stage.width),h=Math.round(stage.height);
    if(!(w>0&&h>0))return null;
    const known=Number.isFinite(x)&&Number.isFinite(y);
    const repeat=course?.home&&!course.selected&&course.phase>0&&
      (known?Math.hypot(course.x-x,course.y-y)<=2:!Number.isFinite(course.x))?course:null;
    let local=null;
    if(repeat?.target.local)local=repeat.target;
    else if(!repeat&&!chartAim.model&&(pin||freePos.lengthSq()<205*205)){
      const rect=known?canvas.getBoundingClientRect():null;
      local=galaxyAtPointer(camera,rect?x-rect.left:w*.5,rect?y-rect.top:h*.5,w,h,pin);
      // Where the stars of the study can be chosen, the one under the pointer goes first.
      if(known&&overStar&&!touch&&!pin)local=null;
    }
    let target,ray,origin,distance;
    if(local){
      target=local;origin=freePos.clone();
      ray=new T.Vector3().subVectors(target.centre,origin);
      distance=ray.length();
      if(!(distance>1e-10))return null;
      ray.multiplyScalar(1/distance);
      chartAim.update(false);
    }else{
      if(!webFlightOn||pin||overStar&&!touch)return null;
      // Over a crowd (false) a key names no galaxy either, and W just flies ahead.
      const row=repeat?.target.record||chartUI.pointerTarget(x,y,camera,touch);
      if(!row&&(!key||row===false))return null;
      target=chartAim.acquire(row||undefined,camera,w,h,simTime,refreshApproach);
      if(!target?.ray)return null;
      target.through=true;
      ray=target.ray;origin=target.origin;distance=target.originDistance;
    }
    const size=target.radius*(target.record.nucleus?.00195:1);
    const yaw=repeat?.yaw??freeEuler.y,pitch=repeat?.pitch??freeEuler.x;
    const delta=Math.atan2(-ray.x,-ray.z)-yaw;
    const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
    const tilt=Math.asin(clamp(ray.y,-1,1))-pitch;
    freeVel.setScalar(0);freeBaseSmooth=-1;
    const bookmark=rememberView();
    if(repeat&&bookmark)bookmark.angles.set(pitch,yaw,0,'YXZ');
    course={target,ray,origin,distance,size,centre:target.centre,yaw,pitch,turn,tilt,bookmark,
      span:clamp(Math.log(distance/size),1.6,4),angle:Math.hypot(turn,tilt),
      phase:repeat?.phase||0,back:false,home:false,x,y,exit:exitScale(target,size)};
    homeAt=-Infinity;
    return course;
  }
  function steerCourse(sec){
    const c=course;
    if(!c)return;
    const left=courseDistance(c);
    // Look along the chosen line. A view across a pole must not spin.
    const gaze=c.home||Math.abs(c.turn)>1.65?0:smooth(0,c.span,
      Math.log(c.distance/Math.max(c.distance*.0001,left)));
    const goal=c.back?Math.min(gaze,c.phase):gaze;
    const limit=sec*1.25/Math.max(.0001,c.angle);
    const phase=damp(c.phase,goal,7,sec);
    c.phase=Math.abs(phase-goal)<.0001?goal:c.phase+clamp(phase-c.phase,-limit,limit);
    freeEuler.set(c.pitch+c.tilt*c.phase,c.yaw+c.turn*c.phase,0,'YXZ');
    c.target.bearing?.set(0,0,1).applyEuler(freeEuler);
    if(c.home&&!c.phase&&!keys.b)course=null;
  }
  function courseKeys(){
    const forward=!!(keys.f&&!keys.b);
    if(course?.home){
      if(!keys.b)course.holdBack=false;
      else if(!course.holdBack)releaseCourse();
    }
    if(course&&(realGalaxiesVisible||chart.current||freeGlide||chart.waiting||
        !course.home&&!course.target.local&&!course.target.approaching))releaseCourse();
    if(keys.l||keys.r||keys.u||keys.d){
      if(course){releaseCourse();freeVel.setScalar(0)}
    }else if(forward&&(!forwardHeld||chart.current)||chart.current&&keys.b&&!keys.f){
      takeCourse(skyX,skyY,false,pinHover,true);
    }
    if(course&&(forward||keys.b&&!keys.f)&&course.back!==!!keys.b){
      course.back=!!keys.b;
      freeVel.setScalar(0);
    }
    forwardHeld=forward;
  }
  function arriveHome(c){
    freePos.copy(c.origin);freeVel.setScalar(0);
    c.home=true;c.holdBack=!!keys.b;homeAt=performance.now();
    if(c.bookmark&&c.bookmark===trail.at(-1))trail.pop();
    if(c.selected)chartAim.update(false);
    else if(c.target.approaching)chartAim.releaseRay();
  }
  function courseZoom(amount,x,y,touch=false,pin=''){
    if(!amount||!Number.isFinite(amount)||freeGlide||chart.waiting||
       realGalaxiesVisible||freeDomain!=='cosmic'||mode!=='free')return false;
    const now=performance.now();
    if(!chart.current&&amount>0&&now-homeAt<300)return true;
    const c=course&&!course.home?course:amount<0||chart.current?takeCourse(x,y,touch,pin):null;
    if(!c)return false;
    lastZoom=now;
    let next=courseDistance(c);
    // Retain full precision on repeated zooms to a tiny nucleus.
    if(Math.abs(next-c.signed)<1e-10)next=c.signed;
    next=scaleFlightDistance(next,c.size,amount,c.exit);
    c.signed=next;c.back=amount>0;
    if(c.back&&next>=c.distance*(1-1e-8)){
      arriveHome(c);
    }else{
      freePos.copy(c.centre).addScaledVector(c.ray,-next);
    }
    movingCloser=amount<0;
    freeVel.setScalar(0);freeBaseSmooth=-1;
    rest.wake();stage.request(3);
    return true;
  }
  function courseWheel(ev,pin=''){
    const units=ev.deltaMode===1?16:ev.deltaMode===2?150:1;
    // Precision touchpads can deliver a pinch as a stream of Ctrl-wheel
    // events. Integrate every fractional delta, including sub-pixel values.
    const delta=ev.ctrlKey&&!ev.deltaMode ? .028*clamp(ev.deltaY,-150,150):.008*clamp(ev.deltaY*units,-180,180);
    if(!courseZoom(delta,ev.clientX,ev.clientY,false,pin))return false;
    ev.preventDefault();return true;
  }
  function coursePinch(ratio,x,y,pin=''){
    return courseZoom(2.8*clamp(Math.log(ratio),-1.6,1.6),x,y,true,pin);
  }
  function approachStep(target,distance,amount){
    // One gesture can cross the map origin before the next targeting
    // pass. Keep the survey projection throughout that first step.
    if(amount<0)target.aligned=true;
    return scaleFlightStep(distance,target.record.nucleus?target.radius*.00195:target.radius,amount);
  }
  function chartReach(s=chart.current){
    return Math.max(s.record.nucleus?s.radius*.00009:s.radius*.22,freePos.distanceTo(s.centre));
  }
  const flightSpeed=new ScaleFlight();
  function approachLabel(which){
    if(which==='observable')return 'Observable Universe';
    if(which==='cmb')return 'Microwave sky';
    if(which==='web')return 'Cosmic web';
    if(which==='virgo'||which==='virgo_core')return 'Virgo';
    if(which==='local_group')return 'Local Group';
    if(which==='solar_sky'||which==='sun_gal')return 'Sun';
    if(which?.startsWith('galaxy'))return 'Milky Way';
    return '';
  }
  // Every body of the Solar System belongs to a scene that is built on demand
  // and can fail. Keep the present view until it is there and say what happens.
  // Its images get a moment to arrive. The new view then opens in any case.
  let visitRequest = 0, visitOrigin = null;
  // Whether the visitor is still where the visit began. A film that comes to its
  // end meanwhile opens Explore by itself, which is nobody's change of mind.
  const awaitsVisit = request => request === freeStopReqId && !stage.disposed &&
    (mode === visitOrigin || visitOrigin === 'film' && mode === 'free');
  function showVisit(which, state) {
    visitRequest = state ? freeStopReqId : 0;
    hud.showVisit?.(state ? which : null, state);
  }
  async function readyForVisit(which) {
    // Mode, panel, camera and keyboard stay as they are until the destination
    // opens, so a visitor who stays has lost nothing. Only the opening screen
    // has no view to keep. Explore shows the Galaxy there meanwhile.
    if (mode === 'film' && isPaused && time === 0) setMode('free');
    // A flight to a star ends here, because it would open that star later.
    // In the Solar System the present orbit or flight simply goes on.
    else if (mode === 'free' && freeDomain === 'cosmic') stopHere();
    const near = which === 'earth' || which === 'gaia', request = freeStopReqId;
    const wanted = () => awaitsVisit(request);
    visitOrigin = mode;
    showVisit(which, 'loading');
    // The scene itself waits for no image, so this ends without the network.
    const scene = await (near ? ensureEarthGaia : ensureSolar)(true);
    if (!wanted()) return false;
    if (!scene) { showVisit(which, 'failed'); return false; }
    try { await (near ? scene.prepareView(which) : scene.prepareBodyView(which)); } catch { /* use the stand-ins */ }
    if (!wanted()) return false;
    visitRequest = 0;
    hud.showVisit?.(null, 'open');
    return true;
  }
  // From the message itself: ask again, or stay in the present view.
  function answerVisit(which) {
    if (which) return goFreeStop(which);
    if (!visitRequest) return false;
    if (visitRequest === freeStopReqId) freeStopReqId++;
    visitRequest = 0;
    landed();
    hud.showVisit?.(null, 'stay');
    return true;
  }
  async function goFreeStop(which, opts = {}) { return travel(() => travelTo(which, opts)); }
  async function travelTo(which, opts) {
    if (opts.arrived && reduced) opts = { ...opts, arrived: false }; // set on the way
    rest.wake();
    stage.request(3);
    if(which==='universe'||which==='observable-universe')which='observable';
    if(which==='milky-way')which='galaxy';
    if(which==='local-group')which='local_group';
    if(which==='cosmic-web')which='web';
    if(which==='film_stars'){hud.openFilmStars?.();return}
    if (which === 'case:ALPHA_CEN' || which === 'alpha_cen') {
      void warpToCase('ALPHA_CEN');
      return;
    }
    if (which === 'sgr_a' || which === 'case:SGR_A') {
      void warpToCase('SGR_A');
      return;
    }
    if (which === 'giants' || which === 'case:SCALE_GIANTS') {
      void warpToCase('SCALE_GIANTS', true);
      return;
    }
    if (typeof which === 'string' && which.startsWith('solar:')) {
      void goFreeStop(which.slice(6));
      return;
    }
    if (typeof which === 'string' && which.startsWith('alphacen:')) {
      focusStage(which.slice(9));
      return;
    }
    const direction=which==='sky_direction'?opts.direction:null;
    if(which==='sky_direction'&&(!direction||!Number.isFinite(direction.raDeg)||direction.raDeg<0||direction.raDeg>=360||
      !Number.isFinite(direction.decDeg)||Math.abs(direction.decDeg)>90))return;
    const wasFreeSolar = mode === 'free' && freeDomain === 'solar' && !!solar;
    const wasFreeEarthGaia = mode === 'free' && freeDomain === 'earthGaia' && !!earthGaia;
    const wasFreeCosmic = mode === 'free' && freeDomain === 'cosmic' && activeSceneKey === 'cosmic';
    const isCosmicCard = typeof which === 'string' && (which.startsWith('CL_') || which.startsWith('GIANT_POS_') || COSMIC_GAL_SET.has(which));
    const parts=typeof which==='string'&&which.startsWith('view:')?which.split(':'):null;
    const nearby=parts?neighbourView(parts[1],camera.aspect,parts[2]):null;
    if(parts&&!nearby)return;
    const visit=typeof which==='string'&&which.startsWith('visit:');
    const find=visit||typeof which==='string'&&which.startsWith('find:');
    const chosen=find?getHighlightEntry(which.slice(visit?6:5)):null;
    const image=typeof which==='string'&&which.startsWith('nebula:');
    const neb=image?getCaseById(which.slice(7)):null;
    if(image&&neb?.kind!=='nebula')return;
    if(find&&!chosen){if(!visit)warpToCase(which.slice(5),true);return}
    let catalogueRow=null,prepared=null;
    if(isSurveyRow(which)){
      const serial=++freeStopReqId;
      catalogueRow=chart.record(which);
      if(!catalogueRow){
        await chart.ensure(true);
        if(serial!==freeStopReqId||stage.disposed)return;
        catalogueRow=chart.record(which);
      }
      if(!catalogueRow)return;
      prepared=await chart.prepare(catalogueRow,rehearseNucleus);
      if(!prepared||serial!==freeStopReqId||stage.disposed)return;
      rest.wake();stage.request(3);
    }
    const isCosmic = COSMIC_STOPS.has(which) || isCosmicCard || !!nearby || find || image || !!catalogueRow;
    const isEarthGaia = which === 'earth' || which === 'gaia';
    const isSolarStop = !isCosmic && !isEarthGaia;
    const isSolarOverview = which === 'solar' || which === 'overview';
    // From the map into the Solar System the way leads into the point that is the Sun, and from there out onto the map again.
    if (!isCosmic && wasFreeCosmic && !opts.instant && !reduced && !opts.arrived && (isEarthGaia || isSolarOverview || Object.hasOwn(SOLAR_INFO, which))) {
      // It loads on the way.
      void (isEarthGaia ? ensureEarthGaia : ensureSolar)(true).then(scene => isEarthGaia ? scene?.prepareView(which) : scene?.prepareBodyView(which)).catch(() => {});
      await travelTo('sun_gal', { into: which, then: opts });
      return;
    }
    // Out of a star as well.
    const within = mode === 'case' && activeSceneKey === 'hypotheses' ? getHighlightEntry(activeCaseObj?.id) : null;
    const outOf = !isCosmic || opts.instant || reduced || which === 'solar_sky' ? null : (wasFreeSolar || wasFreeEarthGaia) && activeSceneKey === freeDomain ? SUN_POINT
      : within && !within.caseObj.isContext && Number.isFinite(within.x + within.y + within.z) ? within : null;
    // An obsolete bookmark must never put the visitor in an unrelated orbit.
    if(isSolarStop&&!isSolarOverview&&!Object.hasOwn(SOLAR_INFO,which))return;
    if(isCosmicCard&&which.startsWith('CL_')&&!cosmic?.getCosmicLandmark?.(which))return;
    if(isCosmicCard&&which.startsWith('GIANT_POS_')&&!cosmic?.getGiantLandmark?.(which))return;
    // Re-clicking the body you are already orbiting stays right at your chosen angle/zoom (no pull-back!).
    const stays = isSolarStop && !isSolarOverview && wasFreeSolar && activeSceneKey === 'solar' && solarFocus?.key === which && !opts.recenter && !freeGlide;
    freeStopReqId++;
    if (opts.arrived) landingVisit = freeStopReqId;
    openCaseReqId++;
    enteringStar=false;
    if (stays) void solar.prepareBodyView(which); // asks again for an image that has failed
    else if (!isCosmic && !await readyForVisit(which)) return;
    showVisit(null);
    if(wasFreeCosmic&&isCosmic&&(catalogueRow||nearby||COSMIC_GAL_SET.has(which)||
       chart.current||focusNeighbour))rememberView();
    if(!isCosmic)trail.length=0;
    chartUI.dismiss();
    const departing=wasFreeCosmic&&isCosmic?chart.current:null;
    if(!catalogueRow)chart.cancel();
    if(!departing&&!catalogueRow)chart.clear();
    if(realGalaxiesVisible&&!SURVEY_STOPS.has(which))setSurveyMode(false);

    if (stays) {
      hud.setActiveFreeStop?.(which);
      hud.showSolarCard?.(which, { orbitsPaused: !!solar.orbitsPaused, image: pictureState(which) });
      return;
    }

    if (mode !== 'free') setMode('free');
    else cancelPassage();
    preCaseReturn = null;
    freeStopKey=which;
    if (which !== 'discover') hud.dismissHint?.();
    sightline=direction;
    locatedStar=chosen;
    if(chosen)showItsKind(chosen.caseObj);
    focusNebula=neb;
    focusNeighbour=parts?NEIGHBOURS.get(parts[1]):NEIGHBOURS.get(which)||null;
    hud.hideNebulaCard?.();
    freeVel.set(0, 0, 0);
    resetFreeSpeed(true);
    freeGlide = null;
    clearSolarFocus({ hideCard: (!isSolarStop || isSolarOverview) && !isCosmicCard });
    hud.setFreeDomain?.(isCosmic ? 'cosmic' : 'solar');
    if (!isCosmicCard) hud.setActiveFreeStop?.(opts.into ?? (catalogueRow?'web':find?'located':which));
    else if (COSMIC_GAL_SET.has(which)) hud.setActiveFreeStop?.('view:'+which);

    const setPose = (px, py, pz, tx, ty, tz) => {
      forgetPast();
      freePos.set(px, py, pz);
      camera.position.copy(freePos);
      camera.lookAt(tx, ty, tz);
      freeEuler.setFromQuaternion(camera.quaternion, 'YXZ');
      freeEuler.z = 0;
    };

    if (isSolarStop) {
      rest.wake();
      stage.request(2);
      freeDomain = 'solar';
      const view = solar.getBodyView?.(which) || { pos: [196, 128, 255], target: [0, -2, 130] };
      const focusKey = isSolarOverview ? null : which;
      if (focusKey) hud.showSolarCard?.(focusKey, { orbitsPaused: !!solar.orbitsPaused, image: pictureState(focusKey) });
      if (opts.arrived) {
        // From far outside, with the Sun in the middle, the view moves to the place that was chosen.
        const s = solar.sunPos ?? _tmp.set(0, 0, 0), [vx, vy, vz] = view.pos, out = Math.max(2.4, 900 / Math.max(1, Math.hypot(vx - s.x, vy - s.y, vz - s.z)));
        setPose(s.x + (vx - s.x) * out, s.y + (vy - s.y) * out, s.z + (vz - s.z) * out, s.x, s.y, s.z);
        dawn = 0;
      }
      if (opts.arrived || wasFreeSolar && activeSceneKey === 'solar' && !opts.instant && !reduced) {
        // Silky in-domain camera glide between Solar System planets & moons (no black cut!)
        _gQuatA.setFromEuler(freeEuler);
        _tmp.set(view.pos[0], view.pos[1], view.pos[2]);
        _aim.set(view.target[0], view.target[1], view.target[2]);
        _gMat.lookAt(_tmp, _aim, _up);
        _gQuatB.setFromRotationMatrix(_gMat);
        const travelDist = freePos.distanceTo(_tmp);
        freeGlide = {
          elapsed: 0,
          // Time to turn there, to see what it is, and to watch it grow.
          duration: clamp(0.9 + Math.log10(1 + travelDist / 12) * 0.62, 0.9, 2.6),
          fromPos: freePos.clone(),
          toPos: _tmp.clone(),
          fromQ: _gQuatA.clone(),
          toQ: _gQuatB.clone(),
          trackKey: view.isMoon ? which : null,
          facing: focusKey || opts.arrived ? _aim.clone() : null,
          focusOnArrive: focusKey
        };
        if(focusKey&&travelDist>.02)preparePassage(focusKey==='sun'?'star':'planet');
      } else {
        transitionVeil = Math.max(transitionVeil, 0.96);
        hud.setWarpVeil(transitionVeil);
        setPose(view.pos[0], view.pos[1], view.pos[2], view.target[0], view.target[1], view.target[2]);
        if (focusKey) enterSolarFocusFromPose(focusKey);
      }
      return;
    }

    if (!(isEarthGaia && wasFreeEarthGaia && activeSceneKey === 'earthGaia' && !opts.instant && !reduced) && !(isCosmic && (wasFreeCosmic || outOf)) && !opts.arrived) {
      transitionVeil = Math.max(transitionVeil, 0.96);
      hud.setWarpVeil(transitionVeil);
    }
    const moveCosmic = (px, py, pz, tx, ty, tz) => {
      freeDomain = 'cosmic';
      _tmp.set(px,py,pz);
      _aim.set(tx,ty,tz);
      if(which==='galaxy'||which==='galaxy_face'||which==='galaxy_edge'||which==='sun_gal'&&!opts.into)stepBeside(_tmp,_aim);
      if(outOf){
        // The Sun or the star as a point in the middle, in line with where the flight goes.
        const {x,y,z}=outOf,line=story_from.set(x-_aim.x,y-_aim.y,z-_aim.z);
        if(line.length()<.002)line.set(_tmp.x-x,_tmp.y-y,_tmp.z-z);
        line.normalize().multiplyScalar(starReach(outOf));
        story_view.copy(_aim);story_to.copy(_tmp);
        setPose(x+line.x,y+line.y,z+line.z,x,y,z);
        _aim.copy(story_view);_tmp.copy(story_to);
        leaving={star:outOf,sec:0};
        hud.setWarpVeil(transitionVeil=0);
      }
      const flying=wasFreeCosmic||outOf;
      if(flying&&!opts.instant&&!reduced&&freePos.distanceToSquared(_tmp)<1e-18){
        // Changing the observing direction at the Sun is a rotation.
        // Keep the eye fixed and suppress the travel and arrival sounds.
        const turn=planFlight(freePos,freeEuler,_tmp,_aim);
        if(Math.hypot(turn.turn,turn.tilt)>.002)freeGlide=turn;
        else setPose(_tmp.x,_tmp.y,_tmp.z,_aim.x,_aim.y,_aim.z);
      }else if (flying && !opts.instant && !reduced && freePos.distanceToSquared(_tmp)>1e-18) {
        let localScale=Math.min(freePos.length(),Math.hypot(freePos.x-SOLAR_X,freePos.y-SOLAR_Y,freePos.z-SOLAR_Z));
        for(const g of NEIGHBOURS.values())localScale=Math.min(localScale,freePos.distanceTo(g.centre));
        freeGlide=departing?
          planChartFlight(freePos,freeEuler,_tmp,_aim,departing,prepared):
          planFlight(freePos,freeEuler,_tmp,_aim,localScale);
        const kind=chosen?voiceOf(chosen.caseObj):neb?'star'
          :which==='observable'||which==='cmb'?'horizon'
          :which==='solar_sky'||which==='sun_gal'?'star':'galaxy';
        freeGlide.caption=catalogueRow?surveyName(catalogueRow):chosen?.caseObj?.shortName||
          neb?.shortName||focusNeighbour?.name||approachLabel(which);
        preparePassage(kind);
      } else {
        setPose(_tmp.x, _tmp.y, _tmp.z, _aim.x, _aim.y, _aim.z);
      }
      transfer(freeGlide,departing,prepared);
    };
    if(opts.into&&wasFreeCosmic){
      const axis=starApproach(SUN_POINT,freePos);
      moveCosmic(SOLAR_X+.0007*axis.x,SOLAR_Y+.0007*axis.y,SOLAR_Z+.0007*axis.z,SOLAR_X,SOLAR_Y,SOLAR_Z);
      if(freeGlide)Object.assign(freeGlide,{into:opts.into,then:opts.then,duration:clamp(freeGlide.duration,1.4,3)});
      else void travelTo(opts.into,{...opts.then,arrived:true});
      return;
    }
    if(catalogueRow){
      hud.hideSolarCard?.();
      const state=prepared;
      const {pos,aim}=surveyPose(state,wasFreeCosmic?freePos:_tmp.set(0,0,0),
        camera.aspect,fitVerticalFov(52,camera.aspect),opts.pose);
      moveCosmic(pos.x,pos.y,pos.z,aim.x,aim.y,aim.z);
      return;
    }
    // A failed or stalled Planck map is asked for again, also when the camera is already there.
    if(which==='cmb'||which==='observable')void cosmic.preloadCmb?.();
    // The same holds for the galaxy surveys and for the stars of the study.
    if(which==='cmb'||which==='observable'||SURVEY_STOPS.has(which))void chart.ensure(true);
    if(which==='discover'||which==='study')askForStars();
    if(neb){
      cosmic.retryNebula?.(neb.id);
      // Approach along the telescope sightline. Distances are in the same
      // units as the actual field, including the smallest planetary nebulae.
      const offset=starApproach(neb,_tmp.set(SOLAR_X,SOLAR_Y,SOLAR_Z));
      const height=Math.tan(fitVerticalFov(52,camera.aspect)*Math.PI/360);
      const reach=neb.widthUnits/(1.46*height*Math.min(1,camera.aspect));
      moveCosmic(neb.x+offset.x*reach,neb.y+offset.y*reach,neb.z+offset.z*reach,neb.x,neb.y,neb.z);
      if(!freeGlide)audio.playSfx?.('focus');
      return;
    }
    if(chosen){
      const {x,y,z}=chosen;
      const axis=starApproach(chosen,wasFreeCosmic?freePos:_tmp.set(SOLAR_X,SOLAR_Y,SOLAR_Z));
      const reach=starReach(chosen)*(visit?.29:1);
      const speed=freeMul;
      moveCosmic(x+reach*axis.x,y+reach*axis.y,z+reach*axis.z,x,y,z);
      if(visit){
        const approachStage=ensureHypotheses(true);
        const cue=narration.caseCues?.[chosen.caseObj.id];
        if(cue)audio.preloadCue(cue);
        // The flight carries its own sound. A direct jump has no travel noise.
        // Keep Explore active for the whole approach. A cancelled glide
        // cannot open its old destination after another choice.
        if(freeGlide){
          freeGlide.inspect=chosen;freeGlide.model=opts.model;
          if(opts.hop){
            // Straight on, fastest in the middle, so that the stars rush by all the way and not only at the start.
            freeGlide.hop=true;freeGlide.duration=HOP_SEC;freeGlide.hopFrom=opts.from;
            freeGlide.fromQ=new T.Quaternion().setFromEuler(freeEuler);
          }
          prepareLensInFlight(chosen.caseObj,freeGlide,approachStage);
        }
        else {
          capturePreCaseReturn();
          preCaseReturn.freeMul=speed;
          void openCaseDirect(chosen.caseObj,{initialModel:opts.model});
        }
      }
      return;
    }
    if (nearby) {
      moveCosmic(...nearby);
      return;
    }
    if (isCosmicCard) {
      if (which.startsWith('GIANT_POS_')) {
        const gm = cosmic?.getGiantLandmark?.(which);
        if (gm) {
          const viewD = gm.viewD || (gm.domain === 'cosmic' ? 56 : 0.14);
          // Always turn towards the place. Betelgeuse and Antares lie close
          // together on this map, but on opposite sides of the Sun.
          if (gm.domain === 'cosmic') {
            const dx = -gm.x, dy = -gm.y + 12, dz = -gm.z + 18;
            const dl = Math.max(1e-3, Math.hypot(dx, dy, dz));
            moveCosmic(gm.x + (dx / dl) * viewD, gm.y + (dy / dl) * viewD, gm.z + (dz / dl) * viewD, gm.x, gm.y, gm.z);
          } else {
            moveCosmic(gm.x + viewD * 0.55, gm.y + viewD * 0.58, gm.z + viewD * 0.78, gm.x, gm.y, gm.z);
          }
        }
      } else if (which.startsWith('CL_')) {
        const lm = cosmic?.getCosmicLandmark?.(which);
        if (lm) {
          if (which === 'CL_LOCAL_GRP') {
            moveCosmic(-24,18,56,lm.x,lm.y,lm.z);
          } else {
            // Centre the selected object even if the previous pose was
            // nearby and faced away. A lens is seen along Earth's sightline.
            const lens=which==='CL_NGC6505';
            const viewD=lens?1.32:Math.max(42,(lm.rad||22)*2.55);
            const dx=-lm.x,dy=-lm.y+(lens?0:12),dz=-lm.z+(lens?0:18);
            const k=viewD/Math.max(1e-3,Math.hypot(dx,dy,dz));
            moveCosmic(lm.x+dx*k,lm.y+dy*k,lm.z+dz*k,lm.x,lm.y,lm.z);
          }
        }
      } else if (COSMIC_GAL_SET.has(which)) {
        moveCosmic(...neighbourView(which,camera.aspect));
      }
      hud.showSolarCard?.(which, { isOrbit: false });
      return;
    }
    if (which === 'discover') {
      moveCosmic(...discoveryView(camera.aspect));
      if (opts.offerGuide) hud.enableExploreTips?.(opts.offerGuide);
    } else if (which === 'study') {
      // Separate all three measured sightlines in the usable area above the dock.
      if(camera.aspect<.93)moveCosmic(.72,1.57,1.04,.32,0,-.025);
      else moveCosmic(1.71,1.30,.19,.48,0,-.12);
    } else if (which === 'galaxy_face') {
      moveCosmic(.025,2.24,.19,0,0,0);
    } else if (which === 'galaxy_edge') {
      moveCosmic(-2.27,.063,.17,0,0,0);
    } else if (which === 'galaxy_bar') {
      moveCosmic(...BAR_VIEW,0,0,0);
    } else if (which === 'galaxy_arm') {
      moveCosmic(.44,.037,-.33,.22,0,.06);
    } else if (direction) {
      // The target fixes a bearing only. No distance or object is inferred.
      const [l,b]=equToGal(direction.raDeg,direction.decDeg);
      moveCosmic(SOLAR_X,SOLAR_Y,SOLAR_Z,...galToGalaxyUnits(l,b,GALAXY_RADIUS_LY));
    } else if (which === 'solar_sky') {
      // The stars of the study fill the whole sky. Their view shows the Milky Way and both Magellanic Clouds.
      moveCosmic(...starSetView('studySky'));
    } else if (which === 'virgo_core') {
      moveCosmic(virgo.x+8.4,virgo.y+8,virgo.z+5.7,virgo.x,virgo.y,virgo.z);
    } else if (which === 'cmb') {
      // Look along the actual Galactic bearing of the inspectable SMICA field.
      const [x,y,z]=PLANCK_FIELD.direction;
      moveCosmic(x*426,y*426,z*426,x*LAST_SCATTER_RADIUS,y*LAST_SCATTER_RADIUS,z*LAST_SCATTER_RADIUS);
    } else if (which === 'observable') {
      // Frame the full sphere even on very narrow screens.
      const fit=Math.max(1,.449/camera.aspect);
      moveCosmic(910*fit,485*fit,1265*fit,0,0,0);

    } else if (which === 'web') {
      moveCosmic(...WEB_VIEW);
    } else if (which === 'virgo') {
      moveCosmic(24,76,18,virgo.x,virgo.y,virgo.z);
    } else if (which === 'local_group') {
      // Frame both the Milky Way (left) and Andromeda M31 + M33 (right) together across the Local Group (~2.54 Mly)
      // In portrait, project the long axis of the group along the height of the screen.
      if(camera.aspect<1.17)moveCosmic(28,40,40,14,-10,20);
      // A wide screen keeps its right side for the open panel, so all three stand to the left of it.
      else moveCosmic(12, 35.8, 62.2, 24.6, -14.4, 23.7);
    } else if (which === 'lmc') {
      // Frame LMC near Gaia face-on (left), SMC (lower center), and warped Milky Way (upper center-right, zero overlap!)
      moveCosmic(-2.55, -3.20, -4.75, -0.10, -1.70, -1.95);
    } else if (which === 'galaxy') {
      moveCosmic(...starSetView('galaxy'));
    } else if (which === 'sun_gal') {
      moveCosmic(SOLAR_X + 0.14, SOLAR_Y + 0.16, SOLAR_Z + 0.24, SOLAR_X, SOLAR_Y, SOLAR_Z);
    } else if (which === 'earth' || which === 'gaia') {
      freeDomain = 'earthGaia';
      const gp = earthGaia.gaiaGroup?.position || new T.Vector3(4.6, 0.95, 9.4);
      const tgt = which === 'earth'
        ? (earthGaia.europeView ?? {p:[-1.3756478,-0.3848806,1.670886],t:[0.1395007,-0.0196179,0.1433691]})
        : { p: [gp.x - 1.05, gp.y + 0.50, gp.z + 1.25], t: [gp.x, gp.y, gp.z] };
      if (opts.arrived) {
        const [x, y, z] = tgt.p, [tx, ty, tz] = tgt.t;
        setPose(tx + (x - tx) * 9, ty + (y - ty) * 9, tz + (z - tz) * 9, tx, ty, tz);
        dawn = 0;
      }
      if (opts.arrived || wasFreeEarthGaia && activeSceneKey === 'earthGaia' && !opts.instant && !reduced) {
        // Silky continuous camera pan between sunlit ESA Europe and Gaia at L2 (no black cut!)
        transitionVeil = 0;
        hud.setWarpVeil(0);
        _gQuatA.setFromEuler(freeEuler);
        _tmp.set(tgt.p[0], tgt.p[1], tgt.p[2]);
        _aim.set(tgt.t[0], tgt.t[1], tgt.t[2]);
        _gMat.lookAt(_tmp, _aim, _up);
        _gQuatB.setFromRotationMatrix(_gMat);
        freeGlide = {
          elapsed: 0,
          duration: 2.35,
          fromPos: freePos.clone(),
          toPos: _tmp.clone(),
          fromQ: _gQuatA.clone(),
          toQ: _gQuatB.clone(),
          facing: _aim.clone(),
          trackKey: null
        };
      } else {
        setPose(tgt.p[0], tgt.p[1], tgt.p[2], tgt.t[0], tgt.t[1], tgt.t[2]);
      }
      hud.showSolarCard?.(which, { orbitsPaused: !!solar?.orbitsPaused, isOrbit: false, image: pictureState(which) });
    }
  }

  // Helper to sample orbital track
  function sampleOrbitTrack(track, t, lookYaw = 0, lookPitch = 0, distScale = 1, azOff = 0) {
    const [dRaw, azRaw, el, ax, ay, azz, fov, roll] = track.sample(t, _row, 0);
    const d = dRaw * distScale;
    const az = azRaw + azOff;
    const dx = Math.sin(az) * Math.cos(el);
    const dy = Math.sin(el);
    const dz = Math.cos(az) * Math.cos(el);
    const cx = ax + dx * d;
    const cy = ay + dy * d;
    const cz = azz + dz * d;
    camera.position.set(cx, cy, cz);
    camera.lookAt(_aim.set(ax, ay, azz));
    camera.rotateZ(roll);
    if (lookYaw) camera.rotateY(lookYaw);
    if (lookPitch) camera.rotateX(lookPitch);
    camera.fov = fov;
    camera.near = clamp(d * 0.008, 0.000002, 0.05);
    camera.far = Math.max(540, d * 4.2);
    return { cx, cy, cz, d };
  }

  // Frame loop
  const FINALE_PULL_DUR = STORY_TAIL;
  let finalePullSec = -1;
  const freeCosmicWebGain = (r) => lerp(0.88, 1.4, smooth(6, 18, r)) * smooth(0.28, 1.15, r);
  let activeAct6Id = null;
  let activeAct6Morph = null;
  let activeAct6MorphInit = false;

  // Keep the staggered warm-up independent of drawing. Touch devices can wait
  // at the opening screen without a running frame loop or a desktop preload.
  const solarDelay = 0.30, earthDelay = 6.5, hypDelay = 12;
  function streamScenes(elapsed) {
    if (docEdition === 'story' && mode === 'film') {
      // One after the other in the order of the Story, which opens at a star. The planets are only needed after it, so neither the
      // start page nor the film waits for their maps or keeps them in memory. They come during the last act.
      const gate = atStartGate();
      if (!hypPromise && (!gate || elapsed > solarDelay)) void ensureHypotheses();
      if (!earthGaiaPromise && (hypotheses || hypFails >= MAX_SCENE_FAILS)) void ensureEarthGaia();
      if (!solarPromise && earthGaiaWarmed && !gate && time > storyFilm.scenes[11]) void ensureSolar();
      return;
    }
    if (elapsed > solarDelay && !solarPromise) void ensureSolar();
    if (!earthGaiaPromise && (solarWarmed || elapsed > earthDelay || (mode === 'film' && time > 22))) void ensureEarthGaia();
    if (!hypPromise && earthGaiaWarmed && ((isPaused && elapsed > hypDelay) || mode !== 'film' || time > 108)) void ensureHypotheses();
  }
  const rest=stage.own(createExploreRest(stage,audio,canvas));
  // Views that nobody touches slow down and then stand still, see calm.js. flow is the share of its pace at which the
  // clock of the scene runs: it eases to 0 before a view stands still, so nothing stops with a jerk.
  let saving=false,flow=1,calmLevel='full',inMotion=false,swift=false;
  const flightCheck=createFlightCheck();
  const flightDetail=createFlightDetail(stage);
  let savingPicture=false;
  const pacing=stage.own(createCalm({canvas,onWake(){flow=1;rest.wake();stage.request(2)}}));
  // Only a parked Explore view can return to rest after the two fresh draws.
  // Compare lens values at shader precision and the camera at full precision.
  function exploreViewKey() {
    if (chart.waiting || (chart.current && chart.current.passageGain !== 1) ||
        lensSnap || lens.temporal || lens.autoExposure?.enabled) return;
    const image = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, ...Array.from(_lensSm, Math.fround)];
    if (!image.every(Number.isFinite)) return;
    return JSON.stringify([image, freeStopKey, chart.current?.record?.id, realGalaxiesVisible,
      locatedStar?.index, !!sightline, !!hud.exploreLabels, !!hud.isSonifying, cosmic.starSets.choice, cosmic.starSets.status, starBackdrop]);
  }
  const atStartGate = () => mode === 'film' && isPaused && time === 0 && document.body.classList.contains('has-gate');
  let gateTimer = null, gateEpoch = null, gatePausedAt = null;
  function clearGateTimer() {
    if (gateTimer !== null) clearTimeout(gateTimer);
    gateTimer = null;
  }
  function pauseGate() {
    clearGateTimer();
    if (gateEpoch !== null && gatePausedAt === null) gatePausedAt = performance.now();
  }
  function warmAtRest() {
    if (gateEpoch === null) return;
    clearGateTimer();
    if (stage.disposed || !atStartGate()) { gateEpoch = gatePausedAt = null; return; }
    // The preparation of the film loads the scenes in its own order. Before it begins, nothing may run ahead of it.
    if (prepare && !filmPrep && !lean && !caps.touch) return;
    if (!stage.running || document.hidden || !canWarm()) { pauseGate(); return; }
    const now = performance.now();
    if (gatePausedAt !== null) {
      gateEpoch += Math.max(0, now - gatePausedAt);
      gatePausedAt = null;
    }
    streamScenes((now - gateEpoch) / 1000);

    // Wait for a deadline or the completion of a dependency. A pending
    // scene can take arbitrarily long without waking the main thread.
    let due = Infinity;
    if (docEdition === 'story') {
      if (!hypPromise && hypFails < MAX_SCENE_FAILS) due = Math.max(gateEpoch + solarDelay * 1000 + 1, hypRetryAt);
      if (!earthGaiaPromise && earthGaiaFails < MAX_SCENE_FAILS && (hypotheses || hypFails >= MAX_SCENE_FAILS)) due = Math.min(due, Math.max(now, earthGaiaRetryAt));
      if (due < Infinity) gateTimer = setTimeout(warmAtRest, Math.max(250, Math.ceil(due - now)));
      return;
    }
    if (!solarPromise && solarFails < MAX_SCENE_FAILS)
      due = Math.max(gateEpoch + solarDelay * 1000 + 1, solarRetryAt);
    if (!earthGaiaPromise && earthGaiaFails < MAX_SCENE_FAILS)
      due = Math.min(due, Math.max(solarWarmed ? now : gateEpoch + earthDelay * 1000 + 1, earthGaiaRetryAt));
    if (!hypPromise && earthGaiaWarmed && hypFails < MAX_SCENE_FAILS)
      due = Math.min(due, Math.max(gateEpoch + hypDelay * 1000 + 1, hypRetryAt));
    if (due < Infinity) gateTimer = setTimeout(warmAtRest, Math.max(250, Math.ceil(due - now)));
  }
  function updateGate(gate) {
    if (!gate) {
      if (gateEpoch !== null) { clearGateTimer(); gateEpoch = gatePausedAt = null; }
      return;
    }
    if (gateEpoch === null) gateEpoch = performance.now() - simTime * 1000;
    if (gateTimer === null) warmAtRest();
  }
  // The Stage handles visibility, holds and context loss. Page cache
  // transitions can also occur without a matching visibility event.
  const priorActivity = stage.onActivity;
  function gateActivity(active) {
    if (!active) pauseGate();
    priorActivity?.call(stage, active);
  }
  function hidePage() { pageAway = true; pauseGate(); }
  function showPage() {
    if (!pageAway) return;
    pageAway = false;
    if (gatePausedAt !== null || waitingWarmups.size) stage.request();
  }
  // The film asks for a scene that failed MAX_SCENE_FAILS times only after a
  // jump or a visit. When the connection returns, every scene gets all its
  // attempts back, and the first one is due at once, at the opening screen as well.
  function reopenScenes() {
    solarFails = solarRetryAt = earthGaiaFails = earthGaiaRetryAt = hypFails = hypRetryAt = 0;
    warmAtRest();
    stage.request();
  }
  stage.onActivity = gateActivity;
  window.addEventListener('online', reopenScenes);
  window.addEventListener('pagehide', hidePage);
  window.addEventListener('pageshow', showPage);
  stage.own({ dispose() {
    clearGateTimer();
    if (stage.onActivity === gateActivity) stage.onActivity = priorActivity;
    window.removeEventListener('online', reopenScenes);
    window.removeEventListener('pagehide', hidePage);
    window.removeEventListener('pageshow', showPage);
  } });

  // The Story film. story-film.js says what is in view, the functions here draw it.
  let storyShown = '', visitLine = null, storyWait = 0;
  const story_view = new T.Vector3(), story_side = new T.Vector3(), story_up = new T.Vector3(), story_to = new T.Vector3(), story_from = new T.Vector3(), story_turn = new T.Quaternion(), story_sky = new T.Quaternion();
  const UP = new T.Vector3(0, 1, 0);
  function storyPlace(t, visit = false) {
    const place = storyFilm.frame(t).place;
    return place === 'star' ? ensureHypotheses(visit) : place === 'earth' ? ensureEarthGaia(visit) : null;
  }
  // The film never runs into a place that is still loading. It waits at the end of the picture before. A place that
  // could not be loaded gets more attempts for STORY_PATIENCE seconds, so that the voice does not talk over a black picture.
  const STORY_PATIENCE = 20;
  function storyReady(t) {
    const place = storyFilm.frame(t).place;
    if (place === 'star' ? hypotheses : place === 'earth' ? earthGaia : true) { if (place === 'star' || place === 'earth') storyWait = 0; return true; }
    if ((place === 'star' ? hypFails : earthGaiaFails) < MAX_SCENE_FAILS) return false;
    if (storyWait > STORY_PATIENCE) return true;
    void storyPlace(t, true);
    return false;
  }
  // A line may end this much after its slot. The shortest pause between two lines is longer.
  const STORY_SLACK = .25;
  function advanceStory(sec) {
    const cue = findCue(time), scale = audio.enabled && audio.voiceEnabled && !audio._playBlocked ? audio.getFilmTimeScale(cue, time, sec, STORY_SLACK) : 1;
    filmTimeScaleSmooth = scale < .01 ? 0 : damp(filmTimeScaleSmooth, scale, 4.5, sec);
    const next = Math.min(duration, time + sec * rate * filmTimeScaleSmooth);
    if (!storyReady(next)) { void storyPlace(next); storyWait += sec; return true; }
    time = next;
    if (time < duration) return true;
    // The last picture stays, also after a jump to the end from another place. The person takes over from here, and the last sentence is
    // spoken in the open sky: from here on, the controls are theirs.
    drawStory(sec);
    setMode('free', { seamless: true });
    if (narration.handover) { audio.playCueVoice(narration.handover, 0, 'guide'); hud.lastWords?.(narration.handover); }
    freeStopKey = 'discover';
    hud.setActiveFreeStop?.(freeStopKey);
    hud.enableExploreTips?.('film');
    return false;
  }

  function drawStoryStar(f) {
    if (!hypotheses) return 1;
    const cs = storyStars[f.star];
    if (!cs) return 1;
    const key = f.star + '|' + f.model;
    if (storyShown !== key) {
      if (activeSceneKey === 'hypotheses') forgetPast();
      storyShown = key;
      // Sizes and colours of the stars in the picture, where the report names them. The film brings them along.
      const look = narration.storyStars[f.star].look;
      hypotheses.setCase(f.model ? { ...cs, stageType: f.model, _isHypothesisOverride: true, ...(look && { scene: { ...cs.scene, ...look } }) } : { ...cs, stageType: 'single-dip', alone: true });
    }
    mountScene('hypotheses', hypotheses.scene, { veil: 0 });
    const g = f.flux ?? null;
    hypotheses.update(f.phase, simTime, { camera, dimensions, lens, sky, still: true, approach: false, film: true,
      orbitYaw: f.yaw, orbitPitch: f.pitch, orbitZoom: f.zoom, pairs: f.pairs, unseen: f.unseen, glow: f.glow, dust: f.dust, realFlux: g === null ? null : { g, bp: g, rp: g }, isArc: false });
    lens.exposure *= f.light;
    if (f.dim > .002) leadOn(hypotheses.scene, f.dim, [null, starColour(cs), f.last ? LAST_LIGHT : .022, smooth(.25, .8, f.dim)]);
    return f.veil;
  }

  function drawUniverse(f) {
    mountScene('cosmic', cosmic.scene, { veil: 0 });
    const t = f.at, opening = t < 14.5 ? sampleOpening(camera, t, filmLook.yaw, filmLook.pitch, lerp(1, reduced ? 1.29 : 2.15, f.pull), reduced ? 0 : .068 * f.pull, act1Track.sample(t, _row, 0)) : null;
    let { cx, cy, cz, d } = opening || sampleOrbitTrack(act1Track, t, filmLook.yaw, filmLook.pitch);
    const star = getHighlightEntry(storyStars[0]?.id);
    if (star && f.leave > 0) ({ x: cx, y: cy, z: cz } = towardsStar(star, f.leave));
    curCamX = cx; curCamY = cy; curCamZ = cz;
    camera.far = Math.max(8400, d * 5.2);
    if (star && f.one > 0) leadOn(cosmic.scene, f.dim, [star, starColour(star.caseObj), lerp(.0085, .022, smooth(.55, 1, f.leave)), f.one]);
    else leadOn(cosmic.scene, f.dim, [HOME_PLACE, HOME_COLOUR, .013 + .009 * Math.sin(Math.PI * f.flash), f.home], [SUN_PLACE, SUN_COLOUR, lerp(.007, .022, f.near), f.sun]);
    const arrive = 1 - smooth(26.2, 28, t), galaxyOp = (opening?.local ?? smooth(6.2, 9.8, t)) * arrive, nebulae = smooth(19, 22, t) * (1 - smooth(23.4, 25.8, t)) * .34;
    aimCamera();
    cosmic.update({ camX: cx, camY: cy, camZ: cz, time: simTime, camera, dimensions, deepFieldGain: 1.65 * (1 - smooth(10.8, 16.5, t)), galaxyOp,
      localGroupOp: (opening?.local ?? smooth(6.4, 9.4, t)) * smooth(1.6, 3.4, d) * arrive, nebulaeOp: nebulae, beyondGain: f.net, beyondWave: f.wave, opening, story: true });
    cosmic.setState({ reveal: 0, walkableOpacity: 0, tileOpacity: 0, gridOpacity: 0, warpOpacity: 0, solarApproach: 0, solarDiameter: 0,
      time: simTime, viewH: dimensions.y, asteroidOpacity: 0, raysAlpha: 0, contextVisible: false, giantsVisible: false, nebulaeOpacity: nebulae });
    sky.set(.72 * smooth(21.5, 27.2, t));
    lens.bloom = .28 - .06 * smooth(10, 18, t); lens.exposure = 1.04 - .08 * smooth(8, 16, t); lens.sharpness = .22;
    lens.uniforms.knee.value = .52; lens.grade.set(1.02, 1.06, 0, .09);
    return f.veil;
  }

  // Around the Earth, past it and out to Gaia. Lengths are in radii of the drawn Earth.
  function poseEarth(f) {
    const { gaia, sun } = earthGaia.places;
    story_side.crossVectors(UP, sun).normalize();
    // Past the Sun to the lit Earth. Then a curve past its edge and over the rim of the shield to the side of Gaia with its two telescopes.
    const [x, y, z] = f.way, step = 1 - .14 * f.rest, tall = smooth(1.05, .47, camera.aspect);
    story_from.copy(sun).multiplyScalar(x).addScaledVector(story_side, y).addScaledVector(UP, z).multiplyScalar(step);
    // For its looks Gaia stands on one side of the picture and the star on the other, on an upright phone one below the other.
    const see = f.look, slow = f.drift;
    besideGaia(lerp(lerp(-104, -52, f.around), lerp(GAIA_STAR - 100, GAIA_STAR - 150, tall) + 5 * slow, see), lerp(lerp(20, 31, f.around), lerp(32, 40, tall), see),
      lerp(lerp(1.5, 1.3, f.around) * (1 + .35 * tall), lerp(2.6, 3.6, tall) - .12 * slow, see), story_to);
    story_up.copy(story_side).multiplyScalar(-2.6).addScaledVector(UP, 2.9).addScaledVector(sun, -2.2);
    const u = f.pass, v = 1 - u;
    camera.position.set(0, 0, 0).addScaledVector(story_from, v * v).addScaledVector(story_up, 2 * u * v).addScaledVector(story_to, u * u);
    besideGaia(GAIA_STAR, 0, GAIA_STAR_AWAY, story_star);
    // Gaia is upright in the picture when the axis of its turning points up.
    camera.up.lerp(_aim.set(0, 1, 0).applyQuaternion(earthGaia.places.frame), .62 * smooth(.45, 1, u)).normalize();
    story_view.copy(gaia).multiplyScalar(smooth(.12, .74, u));
    if (see > 0) {
      story_view.sub(camera.position).normalize().multiplyScalar(1 - .5 * see).addScaledVector(_aim.copy(story_star).sub(camera.position).normalize(), .5 * see).add(camera.position);
    }
    camera.lookAt(story_view);
    if (filmLook.yaw) camera.rotateY(filmLook.yaw);
    if (filmLook.pitch) camera.rotateX(filmLook.pitch);
    camera.fov = 42;
    const nearest = Math.min(Math.max(.05, camera.position.length() - 1), Math.max(.05, camera.position.distanceTo(gaia) - .3));
    camera.near = clamp(nearest * .035, .012, .14);
    camera.far = Math.max(90, camera.position.length() * 4.5 + 40);
    aimCamera();
    return tall;
  }
  /** Where the star stands in the last picture of Gaia. The next scene begins with the same star at the same place. */
  function gaiaSpot() {
    if (!earthGaia) return { x: .56, y: .12 };
    const { position, quaternion, up, fov, near, far } = camera, kept = [position.clone(), quaternion.clone(), up.clone()];
    up.set(0, 1, 0);
    poseEarth(storyFilm.frame(storyFilm.scenes[4] - .001));
    const { x, y } = story_view.copy(story_star).project(camera);
    position.copy(kept[0]); quaternion.copy(kept[1]); up.copy(kept[2]);
    Object.assign(camera, { fov, near, far });
    aimCamera();
    return { x, y };
  }
  function drawEarth(f, sec) {
    if (!earthGaia) return 1;
    mountScene('earthGaia', earthGaia.scene, { veil: 0 });
    // The stars of the next scene load on the way to Gaia.
    cosmic.starSets.prepare();
    const { sun } = earthGaia.places, tall = poseEarth(f);
    earthGaia.update(1, simTime, { camera, lens, glare, sky, portrait: 0, lights: null, free: true,
      film: { scan: f.scan, turn: (GAIA_STAR - 53.25) * Math.PI / 180 + f.turn, sun: f.sun, height: dimensions.y } });
    drawVisits(f, tall);
    // Out of the point that was the Sun, and at the end into the star that Gaia looks at.
    if (f.dim > .002) {
      const star = f.visits.shown > .5;
      leadOn(earthGaia.scene, f.dim, [star ? story_star : story_up.copy(sun).multiplyScalar(SUN_ON_THE_WAY.distance), star ? starColour(storyStars[0]) : SUN_COLOUR, star ? lerp(.05, .022, f.dim) : .022, smooth(0, .5, f.dim)]);
    }
    return f.veil;
  }
  // The star that Gaia looks at stands in the plane in which its telescopes turn, at this angle and far closer than any star is.
  const GAIA_STAR = 60, GAIA_STAR_AWAY = 2.45, story_star = new T.Vector3();
  /** A place near Gaia: the angle in the plane in which it turns, the height above that plane, both in degrees, and the distance. */
  function besideGaia(angle, high, away, out) {
    const a = angle * Math.PI / 180, e = high * Math.PI / 180;
    return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(away).applyQuaternion(earthGaia.places.frame).add(earthGaia.places.gaia);
  }

  // Gaia turns, and whenever one of its telescopes passes the star, one look leaves one dot at the height of the light of the star.
  function drawVisits(f, tall) {
    const v = f.visits, on = v.shown > .002;
    if (!visitLine) {
      const curve = getRealLc(storyStars[0]);
      if (curve?.flux_g?.length > 20) {
        visitLine = stage.own(createVisitLine(curve));
        void renderer.compileAsync?.(visitLine.root, camera, earthGaia.scene)?.catch(() => {});
      }
      else void ensureLightcurve?.(storyStars[0]?.source_id);
    }
    if (!visitLine) return;
    const { root } = visitLine;
    if (root.parent !== earthGaia.scene) earthGaia.scene.add(root);
    root.visible = on;
    if (!on) { hud.setFilmWords?.(''); return; }
    root.position.copy(story_star); root.quaternion.copy(camera.quaternion);
    const back = story_turn.copy(camera.quaternion).invert(), gap = lerp(.29, .185, tall), toGaia = story_up.copy(earthGaia.places.gaia).sub(story_star).applyQuaternion(back);
    toGaia.multiplyScalar(1 - .13 / toGaia.length()); // The light ends at the opening of the tent
    const low = visitLine.update(v, { gap, drop: 2.5, dot: lerp(.024, .0145, tall) * Math.min(dimensions.y, 1.5 * dimensions.x), shown: v.shown * (1 - smooth(0, .9, f.dim)), wide: lerp(.6, .8, tall), from: story_from.copy(camera.position).sub(story_star).applyQuaternion(back), gaia: toGaia });
    if (v.words <= .01) { hud.setFilmWords?.(''); return; }
    // The words stand beside what they speak of: above the row of dots, then beside the dot that has fallen, or under it on a narrow screen.
    const under = tall > .5, spot = v.late ? story_view.set(low.x + (under ? 0 : .12), low.y + (under ? -.24 : .05), 0) : story_view.set(-2.6 * gap, lerp(.30, .44, tall), 0);
    root.updateMatrixWorld(); spot.applyMatrix4(root.matrixWorld).project(camera);
    hud.setFilmWords?.(v.late ? 'A lower dot means less light' : 'Each dot is one look by Gaia', (spot.x + 1) / 2, (1 - spot.y) / 2, v.words, v.late && !under ? 'left' : 'middle');
  }

  // From the place of one star to the place of the next. The first one is left behind in the middle of the picture, the next one lights up
  // beside it, the view turns to it, and then the way leads straight there, fastest in the middle.
  const flight_from = new T.Vector3(), flight_to = new T.Vector3(), flight_side = new T.Vector3();

  // The night between two places, and in it the points that both of them share. Each of the three scenes has its own.
  function starColour(star) { return bpRpToRgb(star.bp_rp ?? star.bp_rp_seen ?? .8); }
  /** How far beside the star that is left the next one stands: less on an upright screen. */
  function besideAngle() { return lerp(.55, .17, smooth(1.05, .47, camera.aspect)); }
  const leading = new Map(), SUN_PLACE = { x: SOLAR_X, y: SOLAR_Y, z: SOLAR_Z }, HOME_PLACE = { x: 0, y: 0, z: 0 }, SUN_COLOUR = bpRpToRgb(.82), HOME_COLOUR = [1, .95, .86];
  /** left and ahead: [place or null for the middle, colour, disc as a share of the picture, light]. */
  // The light of the last star. It goes out while the Milky Way lights up, so that nothing stands before it.
  const LAST_LIGHT = .011;
  function leadOn(scene, dim, left = null, ahead = null) {
    let points = leading.get(scene);
    if (!points) { points = stage.own(createFlightStars()); leading.set(scene, points); scene.add(points.root); }
    const high = Math.min(1, 1.5 * dimensions.x / dimensions.y), wide = high * dimensions.y / dimensions.x;
    points.root.visible = true;
    points.dim(dim);
    for (const [i, point] of [left, ahead].entries()) points.set(i, point?.[0] ?? null, point?.[1] ?? HOME_COLOUR, [wide * (point?.[2] ?? 0), high * (point?.[2] ?? 0)], point?.[3] ?? 0);
  }
  /** Between the place of the camera, k = 0, and a star, k = 1. The star comes into the middle of the picture. */
  function towardsStar(star, k) {
    const far = _aim.set(star.x, star.y, star.z).distanceTo(camera.position), q = Math.pow(starReach(star) * .29 / far, k);
    camera.position.sub(_aim).multiplyScalar(q).add(_aim);
    story_turn.copy(camera.quaternion);
    camera.lookAt(_aim);
    story_sky.copy(camera.quaternion);
    camera.quaternion.copy(story_turn).slerp(story_sky, smooth(0, .45, k));
    camera.near = Math.min(camera.near, clamp(far * q * .008, .000002, .05));
    return camera.position;
  }
  function drawFlight(f) {
    const a = getHighlightEntry(storyStars[f.from]?.id), b = getHighlightEntry(storyStars[f.to]?.id);
    if (!a || !b) return 1;
    mountScene('cosmic', cosmic.scene, { veil: 0 });
    const course = _aim.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize(), step = starReach(a) * .29;
    flight_side.copy(course).applyAxisAngle(UP, besideAngle());
    flight_from.set(a.x, a.y, a.z).addScaledVector(flight_side, -step);
    flight_to.set(b.x, b.y, b.z).addScaledVector(course, -starReach(b) * .29);
    // Whoever asks for less motion sees the next star wait in the field.
    const u = reduced ? 1 : f.u;
    const go = clamp((u - .12) / .88, 0, 1), turn = smooth(.05, .36, u);
    camera.position.lerpVectors(flight_from, flight_to, go * go * go * (go * (go * 6 - 15) + 10));
    story_view.set(b.x, b.y, b.z).sub(camera.position).normalize().multiplyScalar(turn).addScaledVector(flight_side, 1 - turn);
    camera.lookAt(story_view.add(camera.position));
    // It flashes once where it stands, and grows from then on.
    const flash = Math.exp(-(((u - .17) / .055) ** 2));
    leadOn(cosmic.scene, f.dim, [a, starColour(a.caseObj), lerp(.007, .022, Math.exp(-9 * u)), 1 - smooth(.3, .5, u)],
      [b, starColour(b.caseObj), lerp(.007, .022, go * go) + .008 * flash, smooth(.04, .14, u)]);
    if (filmLook.yaw) camera.rotateY(filmLook.yaw);
    if (filmLook.pitch) camera.rotateX(filmLook.pitch);
    camera.fov = 52 + 16 * Math.sin(Math.PI * go);
    const { x, y, z } = camera.position, r = Math.hypot(x, y, z), toSun = Math.hypot(x - SOLAR_X, y - SOLAR_Y, z - SOLAR_Z);
    const nearest = Math.min(toSun, Math.hypot(x - a.x, y - a.y, z - a.z), Math.hypot(x - b.x, y - b.y, z - b.z));
    camera.near = clamp(nearest * .006, .000002, .15); camera.far = Math.max(2800, r * 4.5 + 1200);
    curCamX = x; curCamY = y; curCamZ = z;
    // The same stars and the same light as in Explore, and always all of them.
    const starNow=performance.now()/1000;
    cosmic.starSets.decide({x,y,z},starNow,true,storyJump);
    aimCamera();
    cosmic.update({ camX: x, camY: y, camZ: z, time: simTime, camera, dimensions, localView: true, explore: true, cssHeight: stage.height, galaxyOp: .96 * cosmic.starSets.model(starBackdrop), galaxyVolume: 1, galaxyStarGain: cosmic.starSets.computed,
      localGroupOp: (1 - skyVeil(toSun)) * .98, neighbourPoints: cosmic.starSets.points,starNow, nebulaeOp: .78 });
    cosmic.setState({ mapMode: 0, reveal: .12 * (1 - smooth(.06, .33, toSun)) * cosmic.starSets.computed, walkableOpacity: 1, walkableSizeScale: .32, walkableRings: 0, selectedIdx: -1, hoveredIdx: -1, time: simTime, viewH: dimensions.y, camDistToSun: toSun,
      gridOpacity: 0, warpOpacity: 0, tileOpacity: 0, asteroidOpacity: 0, raysAlpha: 0, contextVisible: false, giantsVisible: false, realGalaxiesVisible: false, nebulaeOpacity: .78, scanWave: [-10, 0], docDim: 0, solarApproach: 0, solarDiameter: 0 });
    sky.set(.64 * skyVeil(toSun));
    applyCosmicGrade(.18, .96);
    return f.veil;
  }

  function drawSurvey(f) {
    mountScene('cosmic', cosmic.scene, { veil: 0 });
    const { cx, cy, cz, d } = sampleOrbitTrack(surveyTrack, f.at, filmLook.yaw, filmLook.pitch, f.near);
    const star = getHighlightEntry(storyStars[0]?.id);
    let x = cx, y = cy, z = cz;
    if (star && f.dive > 0) ({ x, y, z } = towardsStar(star, f.dive)); // down to the star of the beginning
    if (star && f.turn > 0) { // it stands where the last scene has left it, and from there the view turns to all the others
      story_turn.copy(camera.quaternion);
      placeStar(star, gaiaSpot());
      story_sky.copy(camera.quaternion);
      camera.quaternion.copy(story_turn).slerp(story_sky, f.turn);
    }
    if (star) leadOn(cosmic.scene, f.dim, [star, starColour(star.caseObj), f.close > 0 ? lerp(.009, .022, f.close * f.close) : lerp(.009, .022, f.turn), f.one]);
    curCamX = x; curCamY = y; curCamZ = z;
    const inside = smooth(70, 73.5, f.at);
    // Between the stars each one is a sharp point with the light that Gaia measured, as in Explore. From outside they are one cloud.
    cosmic.starSets.prepare();
    const starNow=performance.now()/1000;
    cosmic.starSets.decide({x,y,z},starNow,true,storyJump);
    const near = smooth(.05, .3, f.dive), drawn = near * cosmic.starSets.marked;
    aimCamera();
    cosmic.update({ camX: x, camY: y, camZ: z, time: simTime, camera, dimensions, deepFieldGain: 0, galaxyOp: inside * lerp(.80, .68, f.reveal), galaxyVolume: lerp(.84, .78, f.reveal), galaxyStarGain: lerp(.46, .32, f.reveal), localGroupOp: 0, nebulaeOp: 0, gaiaLight: f.gaia, handOver: near, starNow });
    sky.set(.62 * (1 - smooth(70.5, 76, f.at)) + .04);
    const s = _actState;
    Object.assign(s, { mapMode: -1, selectedIdx: -1, hoveredIdx: -1, time: simTime, viewH: dimensions.y, camDistToSun: Math.hypot(x - SOLAR_X, y - SOLAR_Y, z - SOLAR_Z), solarApproach: 0, solarDiameter: 0, gridOpacity: 0,
      walkableOpacity: f.examined, walkableSizeScale: .9, walkableRings: 0, warpOpacity: 0, tileOpacity: 0, tileProgress: 0, reveal: f.reveal, asteroidOpacity: 0, contextVisible: false, giantsVisible: false, nebulaeOpacity: 0,
      filterArtefacts: 0, filterKnown: 0, filterTierA: 0, filterTierAUnknown: 0, filterDeep: 0, filterExo: 0, filterHighlights: 0, raysAlpha: 0, docReopen: 1, docDim: Math.max(.55 * f.examined, drawn), bucketFocus: NO_FOCUS, scanWave: f.wave });
    cosmic.setState(s);
    lens.bloom = .24; lens.exposure = .98; lens.sharpness = .22; lens.uniforms.knee.value = .58; lens.grade.set(1.02, 1.05, 0, .09);
    return f.veil;
  }
  const NO_FOCUS = [0, 0, 0];

  // Back out through everything. It ends on the view in which the person starts to fly.
  function drawEnding(f) {
    mountScene('cosmic', cosmic.scene, { veil: 0 });
    const { u, pull } = f, e = pull * pull * pull * (pull * (pull * 6 - 15) + 10);
    const [d0, az0, el0, ax0, ay0, azz0, fov0] = finaleTrack.sample(lerp(250, 255, u), _row, 0), [px, py, pz, tx, ty, tz] = discoveryView(camera.aspect);
    const dx = px - tx, dy = py - ty, dz = pz - tz;
    let d = lerp(d0, Math.hypot(dx, dy, dz), e), az = lerp(az0, Math.atan2(dx, dz), e), el = lerp(el0, Math.atan2(dy, Math.hypot(dx, dz)), e);
    const ax = lerp(ax0, tx, e), ay = lerp(ay0, ty, e), am = lerp(azz0, tz, e), star = getHighlightEntry(storyStars[3]?.id), arc = star ? reduced ? 1 : f.arc : 1;
    if (arc < 1) {
      // The last star stands far below the Milky Way. From behind it the way leads around the whole galaxy, which stays in the picture, up to
      // the view from above. Less motion shows that view at once.
      story_from.set(star.x - ax, star.y - ay, star.z - am).normalize().applyAxisAngle(UP, -.3).multiplyScalar(.35);
      story_from.x += star.x - ax; story_from.y += star.y - ay; story_from.z += star.z - am;
      const flat = Math.hypot(story_from.x, story_from.z), turn = Math.atan2(story_from.x, story_from.z) - az;
      az += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - arc);
      el = lerp(Math.atan2(story_from.y, flat), el, arc);
      d = Math.exp(lerp(Math.log(story_from.length()), Math.log(d), arc));
    }
    const cx = ax + Math.sin(az) * Math.cos(el) * d, cy = ay + Math.sin(el) * d, cz = am + Math.cos(az) * Math.cos(el) * d;
    camera.position.set(cx, cy, cz);
    camera.lookAt(_aim.set(ax, ay, am));
    if (arc < 1) {
      story_turn.copy(camera.quaternion);
      camera.lookAt(_aim.set(star.x, star.y, star.z));
      camera.quaternion.slerp(story_turn, f.look);
    }
    if (filmLook.yaw) camera.rotateY(filmLook.yaw * (1 - e));
    if (filmLook.pitch) camera.rotateX(filmLook.pitch * (1 - e));
    camera.fov = lerp(fov0, 52, e);
    if (star) leadOn(cosmic.scene, f.dim, [star, starColour(star.caseObj), LAST_LIGHT * (.4 + .6 * f.one), reduced ? 0 : f.one]);
    const r = Math.hypot(cx, cy, cz), toSun = Math.hypot(cx - SOLAR_X, cy - SOLAR_Y, cz - SOLAR_Z);
    camera.near = lerp(clamp((arc < 1 ? Math.min(d, Math.hypot(cx - star.x, cy - star.y, cz - star.z)) : d) * .008, .000002, .05), clamp(Math.min(r, toSun) * .006, .000002, .15), e);
    camera.far = lerp(Math.max(540, d * 4.2), Math.max(2800, r * 4.5 + 1200), e);
    curCamX = cx; curCamY = cy; curCamZ = cz;
    // The set of stars that Explore shows, so that nothing changes when it takes over.
    const starNow=performance.now()/1000;
    cosmic.starSets.decide({x:cx,y:cy,z:cz},starNow,false,storyJump);
    aimCamera();
    cosmic.update({ camX: cx, camY: cy, camZ: cz, time: simTime, camera, dimensions, deepFieldGain: e * freeCosmicWebGain(r), handOver: e, starNow, galaxyOp: lerp(.86, .96 * cosmic.starSets.model(starBackdrop), e), galaxyVolume: 1, galaxyStarGain: lerp(.92, cosmic.starSets.computed, e), localGroupOp: e * smooth(.95, 2.15, r) * .98, nebulaeOp: lerp(.35, .78, e) });
    cosmic.setState({ mapMode: 0, reveal: 1 - e,
      // Their light is lowest when they change into their look in Explore. By then all checked stars are there.
      walkableOpacity: smooth(0, .02, u) * smooth(.02, .25, Math.abs(e - .6)), walkableRings: f.rings, time: simTime, viewH: dimensions.y, gridOpacity: 0, warpOpacity: 0, tileOpacity: 0, asteroidOpacity: 0, contextVisible: false, giantsVisible: false,
      nebulaeOpacity: lerp(.35, .78, e), raysAlpha: 0, selectedIdx: -1, hoveredIdx: -1, camDistToSun: toSun, scanWave: [-10, 0], docDim: 0 });
    sky.set(lerp(.06 * (1 - smooth(1.2, 3, d)), .24 * (1 - smooth(1.15, 2.85, r)), e));
    applyCosmicGrade(lerp(.24, .18, e), lerp(1, .96, e));
    return f.veil;
  }

  // Behind the start screen every place of the Story is drawn once in the dark. What a first picture has to upload is then
  // done before the film begins, and no flight waits for it.
  let storyRehearsal = null;
  async function rehearseStory() {
    const late = !galaxiesThere || cosmic.surveySorting;
    await drawPlaces(storyFilm.rehearsal);
    // Nobody waits for late galaxies.
    if (late) void rehearseGalaxies();
  }
  // The places that show the galaxies are drawn once more when they are there, as long as the start screen is up.
  async function rehearseGalaxies() {
    if (!await readyGalaxies()) return;
    // The first preparation holds the resolution as well, so it ends before. The repeat after a lost context does not, and
    // waiting for it would leave no time before the film. A tab that was left meanwhile draws them after the return.
    while ((bootWarming || cosmic.surveySorting || !canWarm()) && atStartGate() && !stage.disposed) await (canWarm() ? nextFrame() : warmFrame());
    // After a lost context another run follows.
    if (galaxiesThere) await drawPlaces(storyFilm.rehearsal.filter(t => storyFilm.frame(t).place === 'universe'));
  }
  // A new run takes over from an older one, and only the last run gives back what the first one has changed.
  let rehearsalRun = 0, heldScale = null;
  async function drawPlaces(times) {
    if (stage.disposed || !atStartGate() || !hypotheses || !earthGaia) return;
    const run = ++rehearsalRun;
    // These pictures upload and say nothing about the speed of the film, so they must not lower its resolution.
    if (stage.adaptive) {
      heldScale = stage.budget?.scale ?? 1;
      stage.adaptive = false;
    }
    try {
      for (const t of times) {
        await calm();
        if (run !== rehearsalRun || !atStartGate() || stage.disposed || !canWarm()) break;
        storyRehearsal = t;
        stage.request();
        await nextFrame();
      }
    } finally {
      if (run === rehearsalRun) {
        storyRehearsal = null;
        if (!stage.disposed) {
          if (heldScale !== null) stage.quality(heldScale, true);
          stage.request();
        }
        heldScale = null;
      }
    }
  }

  // Whether the film has come to this moment in one step. Nothing fades then, so that the picture is the same as after playing up to it.
  let storyAt = -1, storyJump = false;
  function drawStory(sec) {
    // The film can begin between two pictures of the rehearsal.
    const rehearsed = atStartGate() ? storyRehearsal : null, at = rehearsed ?? time, f = storyFilm.frame(at);
    storyJump = Math.abs(at - storyAt) > .5; storyAt = at;
    if (rehearsed !== null) f.veil = 1;
    if (f.place !== 'earth') hud.setFilmWords?.('');
    return f.place === 'star' ? drawStoryStar(f) : f.place === 'universe' ? drawUniverse(f) : f.place === 'earth' ? drawEarth(f, sec) : f.place === 'survey' ? drawSurvey(f) : f.place === 'flight' ? drawFlight(f) : drawEnding(f);
  }

  function run(dt) {
    const sec = Math.min(0.05, Math.max(0.001, dt));
    // The film keeps its full picture, unless the visitor wants to save energy.
    if (dt > 0) savingPicture = false; // Only the draw of a saved picture passes no time.
    if (savingPicture) flightDetail.whole();
    else if (!bootWarming && storyRehearsal === null) flightDetail.update(inMotion && mode !== 'film' || saving && mode === 'film' && !isPaused, sec, !!freeGlide);
    cosmic.easeDust?.(savingPicture ? 1 : dustShare(inMotion && mode !== 'film', saving));
    let flightMotion=0,flightScale=0,flightTurn=0,arrival=null,observedFlux=null,scaleInfo=null,hideSpeed=false;
    let caseFlux=null;
    // The frames that settle into one picture show one moment.
    if (!still.count) simTime += sec * flow;
    stage.time = simTime;
    // Elsewhere another star may stand on the stage, and the points of the film do not belong beside the Earth.
    if (mode !== 'film') {
      storyShown = ''; storyAt = -1;
      if (visitLine) visitLine.root.visible = false;
      hud.setFilmWords?.('');
    }
    camera.up.set(0, 1, 0);
    const portrait = clamp((1.05 - camera.aspect) / 0.58, 0, 1);
    let lights = null;
    glare.strength = 0;
    sky.set(0);
    let veil = 0;
    let veilTint = 'dark';
    const addVeil = (a, tint = 'dark') => {
      if (a > veil) { veil = a; veilTint = tint; }
    };
    if (reenterCooldown > 0) reenterCooldown = Math.max(0, reenterCooldown - sec);
    if (transitionVeil > 0.001) {
      transitionVeil = Math.max(0, transitionVeil - sec * 1.95);
      addVeil(transitionVeil, 'dark');
    }
    if (morphVeil > 0.001) {
      morphVeil = Math.max(0, morphVeil - sec * 2.15);
      addVeil(morphVeil, 'dark');
    }

    // Gentle user look damping in film mode
    filmLook.yaw = damp(filmLook.yaw, filmLook.tYaw, 10, sec);
    filmLook.pitch = damp(filmLook.pitch, filmLook.tPitch, 10, sec);
    caseOrbit.yaw = damp(caseOrbit.yaw, caseOrbit.tYaw, 10, sec);
    caseOrbit.pitch = damp(caseOrbit.pitch, caseOrbit.tPitch, 10, sec);
    caseOrbit.zoom = damp(caseOrbit.zoom, caseOrbit.tZoom, 10, sec);
    if (starArrival >= 0) {
      starArrival = mode === 'case' && starArrival < 2.4 ? starArrival + sec : -1;
      if (starArrival >= 0) caseOrbit.zoom = caseOrbit.tZoom * Math.exp((activeCaseObj.isContext ? .7 : 2.3) * Math.exp(-2.2 * starArrival));
    }
    if (hop) moveHop(sec);
    if (landing && landingVisit !== freeStopReqId) landed();
    for (const points of leading.values()) points.root.visible = false;
    if (mode !== 'free' || freeDomain === 'cosmic') dawn = -1;
    if (mode !== 'free' || freeDomain !== 'cosmic') leaving = null;

    // Strictly sequential background streaming: Solar (load+warm) -> Earth/Gaia (load+warm) ->
    // Hypotheses (ONLY after Act 2 finishes, or while idle on Start Gate > 12 s) so heavy builds
    // never pile up or steal frames during the Solar System / Earth flythrough.
    if (!atStartGate()) streamScenes(simTime);
    resumeHypRest();
    if (!ztfPreloaded && hypotheses && (prewarmer.state?.done || hypSerialWarmed) && mode === 'film' && time > 145) {
      ztfPreloaded = true;
      void ensureZtfLightcurves?.();
    }

    let speedKmS = 0;
    let distKm = 0;
    let distLabel = 'DISTANCE';
    let starLabel = 'GAIA DR4';
    let pinsVisible = false;
    let earthPinsFade = 0;
    let warpLegendVisible = false;
    guidesFading = false;
    let imaginedHorizon = false;
    let opening=null;
    let tributeCardActive = false;
    let actIndex = 0;
    let currentCue = null;

    // At its end the film hands over, and the rest of this picture already belongs to Explore.
    if (mode === 'film' && docEdition === 'story' && (isPaused || advanceStory(sec))) {
      const { act, index } = findAct(time);
      actIndex = index;
      currentCue = findCue(time);
      hasPrevGal = false;
      addVeil(drawStory(sec), 'dark');
      const vp = currentCue ? audio.getVoiceProgress?.('film', currentCue.id) : null;
      hud.updateTimeline({ time, paused: isPaused, act, cue: currentCue, cueProgress: vp && !vp.ended ? vp.p : currentCue ? clamp((time - currentCue.start) / (currentCue.end - currentCue.start), 0, 1) : 0, infographic: null, stars: cosmic.starSets.drawn, edition: docEdition });
    } else if (mode === 'film') {
      if (!isPaused) {
        const preCue = findCue(time);
        const prologue=preCue?.id==='s01_01';
        const planetary=preCue?.id===SOLAR_LINE;
        const outward=hasOuterFlight(time);
        // Caption and music-only playback follow the same route as the narration.
        const instrumental = docEdition === 'story' && (!audio.enabled || !audio.voiceEnabled ||
          audio._playBlocked || (preCue && audio.missing?.has?.(preCue.audio)));
        const vScale = instrumental?1:audio.getFilmTimeScale(preCue, time, sec);
        // Smoothly damp pacing shifts (e.g. 1.0x -> 0.54x at c02_02 over Europe) so the camera never lurches;
        // still allow instant 0.0 hold at the very end of a cue slot so narration never overlaps.
        if (instrumental&&preCue) filmTimeScaleSmooth=vScale;
        else if (vScale < 0.01) filmTimeScaleSmooth = 0;
        else filmTimeScaleSmooth = damp(filmTimeScaleSmooth, vScale, 4.5, sec);
        let nextTime = Math.min(duration, time + sec * rate * filmTimeScaleSmooth);
        if(prologue){
          // Keep the intended travel time with captions alone. A pause must
          // freeze the same pose as the last frame of the spoken version.
          const el=audio.voiceEl;
          const voiced=audio.enabled&&audio.voiceEnabled&&!audio.missing?.has?.(preCue.audio);
          const live=voiced&&audio.voiceKind==='film'&&audio.activeCueId===preCue.id&&el&&
            !el.paused&&!el.ended&&el.readyState>=2;
          filmTimeScaleSmooth=OPENING_RATE;
          if(live){
            const cuePosition=clamp(audio.voiceClock(sec)??el.currentTime,0,OPENING_SECONDS);
            nextTime=openingFrame(time,sec*rate,cuePosition);
          }else if(voiced&&audio.activeCueId===preCue.id&&el?.ended){
            nextTime=openingFrame(time,sec*rate,OPENING_SECONDS,true);
          }else{
            nextTime=time+(vScale<.01?0:sec*rate*OPENING_RATE);
          }
        }
        if(prologue&&nextTime>=preCue.end)filmTimeScaleSmooth=OPENING_EXIT_RATE;
        const liveJourney = (planetary || outward) && !instrumental && preCue &&
          audio.activeCueId === preCue.id && audio.isVoiceSpeaking('film') && audio._stallSec <= 2.5;
        const clock = liveJourney ? audio.voiceClock(sec) : null;
        const waiting = !instrumental && vScale < .01;
        if (planetary) {
          nextTime = solarFrame(time, sec * rate, clock, waiting);
          filmTimeScaleSmooth = nextTime >= preCue.end ? 1 : SOLAR_RATE;
        }
        if (preCue && !prologue && !planetary && !outward && vScale < 0.01 && nextTime > preCue.end - 0.06) {
          nextTime = Math.max(time, preCue.end - 0.06);
        }
        if (docEdition === 'story' && time < 70 && nextTime >= OUTWARD_START) {
          nextTime = outwardFrame(time, nextTime, sec * rate, clock, outward && waiting);
          if (outward) filmTimeScaleSmooth = 1;
          if (!solar && solarFails < MAX_SCENE_FAILS) {
            nextTime = Math.min(nextTime, Math.max(time, OUTWARD_START - .0001));
            if (!solarPromise) void ensureSolar();
          }
        }
        // Never skip past the Solar System entry (28 s) or Europe/Gaia handoff (44 s) while a scene is still being built
        if (time < 28 && nextTime >= 28 && !solar && solarFails < MAX_SCENE_FAILS) { nextTime = 27.96; if (!solarPromise) void ensureSolar(); }
        if (time < 44 && nextTime >= 44 && !earthGaia && earthGaiaFails < MAX_SCENE_FAILS) { nextTime = 43.96; if (!earthGaiaPromise) void ensureEarthGaia(); }
        time = nextTime;
        if (time >= duration) {
          if (audio.isVoiceSpeaking('film')) {
            time = duration - 0.04;
            finalePullSec = -1;
          } else if (finalePullSec < 0) {
            finalePullSec = 0;
            time = duration;
          } else if (finalePullSec < FINALE_PULL_DUR) {
            finalePullSec = Math.min(FINALE_PULL_DUR, finalePullSec + sec*rate);
            time = duration;
          } else {
            // Keep the final camera pose. Only a completed film gets the handover.
            finalePullSec = -1;
            setMode('free',{seamless:true});
            freeStopKey='discover';
            hud.setActiveFreeStop?.(freeStopKey);
            hud.enableExploreTips?.('film');
            return;
          }
        } else {
          finalePullSec = -1;
        }
      }
      const { act, index } = findAct(time);
      actIndex = index;
      currentCue = findCue(time);
      let infographic = null;

      // Close Act 6 drawer when outside 194..242
      if ((time < 194 || time >= 242) && caseFromFilm) {
        caseFromFilm = false;
        activeAct6Id = null;
        activeAct6Morph = null;
        activeAct6MorphInit = false;
        activeCaseModelOverride = null;
        activeCaseObj = null;
        hud.hideCase();
        hud.setMode('film', { inCase: false, fromFilm: false });
      }

      if (time < 28) {
        // ACT 1: Observable Universe (Planck 2018 CMB) -> Cosmic Web -> Virgo/Laniakea -> Local Group -> Milky Way -> Solar System
        mountScene('cosmic', cosmic.scene, { veil: 0 });
        const vEl1 = audio.voiceEl;
        const isStoryAct1 = docEdition === 'story';
        let targetAct1Off = 0.0;
        let beyondGain = 0.0;
        let beyondWave = 1.0;
        let beyondPull = 0.0;
        let tCam;
        if (isStoryAct1 && time <= 11.8) {
          if(time<2.5){
            const u=clamp(time/2.5,0,1);
            tCam=.10*u*u;
          }else{
            const s01T=clamp((time-2.5)/OPENING_RATE,0,OPENING_SECONDS);
            tCam=openingTime(s01T);
            // The camera withdraws with the change in scale, then descends
            // as the narrator returns to the part we can observe.
            if (s01T >= 19.5 && s01T <= 28.84) {
              beyondPull = smooth(19.55, 23.65, s01T) * (1 - smooth(24.10, 28.7, s01T));
              beyondWave = smooth(19.65, 22.75, s01T);
              beyondGain = smooth(19.68, 21.25, s01T) * (1 - smooth(25.44, 28.3, s01T)) * 1.65;
              imaginedHorizon = beyondGain > .002;
            }
          }
          act1SyncOffset=tCam-time;
        } else {
          targetAct1Off = (!isStoryAct1 && audio.voiceKind === 'film' && audio.activeCueId === 'c01_01' && currentCue && vEl1 && !vEl1.paused && !vEl1.ended && vEl1.readyState >= 2)
            ? clamp(mapSpeechToTrack(C01_01_MAP, audio.voiceClock?.(sec) ?? vEl1.currentTime) - time, -2.5, 2.5)
            : 0.0;
          act1SyncOffset = isPaused ? targetAct1Off : damp(act1SyncOffset, targetAct1Off, 4.2, sec);
          tCam = clamp(time + act1SyncOffset, 0, 28);
        }
        if(tCam<14.5)opening=sampleOpening(camera,tCam,filmLook.yaw,filmLook.pitch,
          lerp(1, reduced?1.29:2.15,beyondPull),reduced?0:.068*beyondPull,act1Track.sample(tCam,_row,0));
        const { cx,cy,cz,d }=opening||sampleOrbitTrack(act1Track,tCam,filmLook.yaw,filmLook.pitch);
        const diveU = smooth(25.2, 28.0, tCam);
        curCamX = cx; curCamY = cy; curCamZ = cz;
        camera.far = Math.max(8400, d * 5.2);
        const deepGain = 1.65 * (1 - smooth(10.8, 16.5, tCam));
        const galOp = (opening?.local??smooth(6.2,9.8,tCam)) * (1 - smooth(24.5, 28.0, tCam));
        const lgOp = (opening?.local??smooth(6.4,9.4,tCam)) * smooth(1.6, 3.4, d) * (1 - smooth(24.5, 28.0, tCam));
        // Highlight Gaia's S-shaped Milky Way warp right as c01_02 says "One warped spiral is our Milky Way".
        const act1Warp = smooth(13.0, 14.6, tCam) * (1 - smooth(18.8, 20.6, tCam)) * 0.52;
        warpLegendVisible = act1Warp > 0.35;
        // At the last approach a whole nebula can fill the frame. Let the
        // stellar panorama take over before its projected plate is resolved.
        const act1Neb = isStoryAct1
          ? smooth(19, 22, tCam) * (1 - smooth(23.4, 25.8, tCam)) * .34
          : smooth(19, 22, tCam) * (1 - smooth(25.2, 27.6, tCam)) * .55;
        aimCamera();
        cosmic.update({ camX: cx, camY: cy, camZ: cz, time: simTime, camera, dimensions, deepFieldGain: deepGain, galaxyOp: galOp, localGroupOp: lgOp, nebulaeOp: act1Neb, beyondGain, beyondWave, opening, story:isStoryAct1 });
        cosmic.setState({ reveal: 0, walkableOpacity: 0, tileOpacity: 0, gridOpacity: 0, warpOpacity: act1Warp,
          solarApproach: isStoryAct1 ? smooth(22.8, 25.6, tCam) : 0,
          solarDiameter: dimensions.y * lerp(.018, .075, smooth(25.3, 28, tCam)), time: simTime, viewH: dimensions.y, asteroidOpacity: 0, raysAlpha: 0, contextVisible: false, giantsVisible: false, nebulaeOpacity: act1Neb });
        // Smoothly tilt the 8K Milky Way backdrop toward the ecliptic plane so entering the Solar System is continuous.
        if (isStoryAct1) sky.set(.72 * smooth(21.5, 27.2, time));
        else {
          _skyBlendQuat.copy(_idQuat).slerp(GAL_TO_ECLIPTIC_QUAT, diveU);
          sky.set(0.76 * smooth(21.5, 27.2, time), 0, diveU > 0.001 ? _skyBlendQuat : null);
        }
        lens.bloom = 0.28 - 0.06 * smooth(10, 18, time);
        lens.exposure = 1.04 - 0.08 * smooth(8, 16, time);
        lens.sharpness = 0.22;
        lens.uniforms.knee.value = 0.52;
        lens.grade.set(1.02, 1.06, 0, 0.09);
        if (!isStoryAct1) addVeil(smooth(27.25, 28.0, time) * .90, 'dark');
        const cDist = filmDistance(d, cx, cy, cz);
        distKm = cDist.compressed ? cDist.text : d * GALAXY_RADIUS_LY * KM_PER_LY;
        distLabel = time < 20 ? 'TO MILKY WAY' : 'TO SUN';
        if(opening?.local===1)distKm=d * GALAXY_RADIUS_LY * KM_PER_LY;
        if(opening?.focus==='virgo'){distKm='Virgo';distLabel='SURVEY'}
        if(opening?.focus==='transition'){distKm='Changing scale';distLabel='VIEW'}
        starLabel = opening?.focus==='virgo' ? 'VIRGO'
          : opening?.focus==='transition' ? 'TOWARDS HOME'
          : opening?.focus==='group' ? 'LOCAL GROUP'
          : opening?.focus==='home' ? 'MILKY WAY'
          : d > 560 ? 'OBSERVABLE' : d > 110 ? 'COSMIC WEB' : d > 58 ? 'VIRGO' : d > 12 ? 'LOCAL GROUP' : 'MILKY WAY';
        if (hasPrevGal && !isPaused && opening?.focus!=='transition') {
          speedKmS = Math.hypot(cx - prevGalX, cy - prevGalY, cz - prevGalZ) * GALAXY_RADIUS_LY * KM_PER_LY / sec;
        }
        prevGalX = cx; prevGalY = cy; prevGalZ = cz; hasPrevGal = opening?.focus!=='transition';
      } else if (usesSolar(time)) {
        // The two Story legs share one dated map. Deep keeps its own cut.
        hasPrevGal = false;
        act1SyncOffset = 0;
        const storyFlight = docEdition === 'story';
        const outward = hasOuterFlight(time);
        lastSolarJourney = storyFlight ? outward ? 'outward' : 'homeward' : null;
        let u;
        if (storyFlight) {
          u = outward ? outwardProgress(time) : solarProgress(solarElapsed(time));
        } else {
          const vEl = audio.voiceEl;
          const live = audio.voiceKind === 'film' && audio.activeCueId === 'c02_01' &&
            currentCue && vEl && !vEl.paused && !vEl.ended && vEl.readyState >= 2;
          const targetOff = live ?
            clamp(currentCue.start + (audio.voiceClock(sec) ?? vEl.currentTime) - time, -1.2, 1.2) : 0;
          if (!isPaused) solarSyncOffset = damp(solarSyncOffset, targetOff, 8, sec);
          u = clamp((time + solarSyncOffset - 28) / 16, 0, 1);
        }
        lastSolarU = u;
        let wpIdx = 0;
        if (solar) {
          mountScene('solar', solar.scene, { veil: 0 });
          const ctx = { camera, lens, glare, sky, dimensions, galToEcliptic: GAL_TO_ECLIPTIC_QUAT, portrait: 0, lights: null, free: false, paused: isPaused };
          ctx.journey = lastSolarJourney;
          const info = solar.update(u, simTime, ctx);
          lights = ctx.lights;
          const nearEarth = !outward && u > (storyFlight ? 24 / HOMEWARD_SECONDS : .76);
          distKm = nearEarth ? (info?.distToEarthKm ?? 1e6) : (info?.distToSunKm ?? 1e9);
          speedKmS = isPaused ? 0 : (info?.speedHintKmS ?? 4.5e5);
          distLabel = nearEarth ? 'TO EARTH' : 'FROM SUN';
          starLabel = info?.waypointLabel || 'SOLAR';
          wpIdx = info?.waypointIdx ?? 0;
        } else if (!solarPromise) {
          void ensureSolar();
        }
        if (!storyFlight) {
          if (time >= 28.4 && time <= 43.4) infographic = { key: 'solar', u, waypoint: wpIdx };
          addVeil((1 - smooth(28.0, 28.75, time)) * .90, 'dark');
        }
        if (!outward) addVeil(smooth(43.65, 44.0, time) * .30, 'atmo');
      } else if (time < 70) {
        // ACT 2B: Sunlit Europe with a clear sky for the ESA tribute -> Moon -> ESA Gaia at L2
        hasPrevGal = false;
        solarSyncOffset = 0;
        const u = (time - 44) / 26;
        if (earthGaia) {
          mountScene('earthGaia', earthGaia.scene, { veil: 0 });
          const ctx = { camera, lens, glare, sky, portrait: 0, lights: null, free: false };
          ctx.journey = docEdition === 'story' ? 'outward' : null;
          ctx.departureMars = solar?.departureMars;
          const info = earthGaia.update(u, simTime, ctx);
          // Portrait: the landscape route frames Europe left of center for the tribute card, which
          // crops Portugal..France on 390 px phones. Yaw toward the member-state centroid instead.
          const euW = portrait * 0.92 * (info?.europeFade ?? 0);
          if (euW > 0.001 && earthGaia.europeAnchor?.(_reframeA)) reframeToward(_reframeA.x, _reframeA.y, _reframeA.z, euW);
          distKm = info?.distToEarthKm ?? 1_500_000;
          speedKmS = isPaused ? 0 : (info?.speedHintKmS ?? 12);
          distLabel = u < 0.44 ? 'EUROPE · ESA' : u < 0.60 ? 'MOON ORBIT' : 'GAIA · L2';
          starLabel = u < 0.44 ? '23 NATIONS' : 'GAIA DR4';
          earthPinsFade = info?.europeFade ?? 0;
        } else if (!earthGaiaPromise) {
          void ensureEarthGaia();
        }
        if (time >= 45.35 && time <= 55.6) {
          infographic = { key: 'tribute', u: (time - 45.35) / 10.25 };
          tributeCardActive = true;
        } else if (time >= 58.6 && time <= 69.2) {
          infographic = { key: 'gaia', u: (time - 58.6) / 10.6 };
        }
        addVeil((1 - smooth(44.0, 44.35, time)) * 0.30, 'atmo');
        if (docEdition !== 'story') addVeil(smooth(69.35, 70.0, time) * .90, 'dark');
      } else if (time < 194) {
        // ACTS 3, 4, 5: The Machine -> The Sieve -> Going Deeper
        mountScene('cosmic', cosmic.scene, { veil: 0 });
        const isStory = docEdition === 'story';
        if (!isStory) addVeil((1 - smooth(70.0, 70.65, time)) * .90, 'dark');
        const act5U = clamp((time - 158) / 36, 0, 1);
        const act5Widen = (isStory && time >= 158) ? smooth(0.055, 0.14, act5U) * (1 - smooth(0.88, 0.99, act5U)) : 0;
        const act5Az = (isStory && time >= 158) ? Math.sin(simTime * 0.07) * 0.065 * act5Widen : 0;
        const { cx, cy, cz, d } = sampleOrbitTrack(surveyTrack, time, filmLook.yaw, filmLook.pitch, lerp(1.0, 1.22, act5Widen), act5Az);
        curCamX = cx; curCamY = cy; curCamZ = cz;
        // Portrait: keep the Sun-centered HEALPix dome (Act 3) centered instead of cropped at the left edge.
        reframeToward(SOLAR_X, SOLAR_Y, SOLAR_Z, portrait * 0.85 * smooth(70.6, 74.0, time) * (1 - smooth(104.0, 110.0, time)));
        // Act 5 Story: pull framing slightly toward the Galactic Centre while the full 46,337-star disc is illuminated.
        if (act5Widen > 0.001) reframeToward(0.20, 0.0, 0.0, act5Widen * (portrait > 0.5 ? 0.22 : 0.44));
        // Keep Milky Way spiral arms & volumetric dust clearly visible across Acts 3-5 while keeping
        // background speckle stars restrained so the 46,337 / 1,914 / 50 data stars never get drowned out.
        const inSieve = smooth(104.0, 111.0, time);
        const inDeep = smooth(156.0, 162.0, time);
        const galOp = smooth(70.0, 73.5, time) * lerp(0.78, lerp(0.64, 0.72, inDeep), inSieve);
        const galVol = lerp(0.82, lerp(0.74, 0.82, inDeep), inSieve);
        const galStars = lerp(0.46, lerp(0.32, 0.36, inDeep), inSieve);
        // While the film tells of the search, the real Gaia stars are on screen, in the time of each narration.
        const searchU = (time - 70) / 38, gaiaLight = time >= 108 ? 0 : isStory ? smooth(0.54, 0.60, searchU) * (1 - smooth(0.91, 0.98, searchU))
          : smooth(0.22, 0.32, searchU) * (1 - smooth(0.68, 0.86, searchU));
        aimCamera();
        cosmic.update({ camX: cx, camY: cy, camZ: cz, time: simTime, camera, dimensions, deepFieldGain: 0, galaxyOp: galOp, galaxyVolume: galVol, galaxyStarGain: galStars, localGroupOp: 0, nebulaeOp: 0, gaiaLight });
        sky.set(0.62 * (1 - smooth(70.5, 76, time)) + 0.04);

        const camDistToSun = Math.hypot(cx - SOLAR_X, cy - SOLAR_Y, cz - SOLAR_Z);
        const state = _actState;
        state.mapMode = -1; state.selectedIdx = -1; state.hoveredIdx = -1;
        state.time = simTime; state.viewH = dimensions.y; state.camDistToSun = camDistToSun;
        state.solarApproach = isStory ? 1 - smooth(71.1, 74, time) : 0;
        state.solarDiameter = dimensions.y * lerp(.025, .009, smooth(70, 73.2, time));
        state.gridOpacity = smooth(74, 80, time) * lerp(0.75, 0.55, inSieve);
        state.walkableOpacity = 0; state.walkableSizeScale = 1.0;
        state.warpOpacity = 0; state.tileOpacity = 0; state.tileProgress = 0;
        state.reveal = 0; state.asteroidOpacity = 0;
        state.contextVisible = false; state.giantsVisible = false; state.nebulaeOpacity = 0;
        state.filterArtefacts = 0; state.filterKnown = 0; state.filterTierA = 0;
        state.filterTierAUnknown = 0; state.filterDeep = 0; state.filterExo = 0;
        state.filterHighlights = 0; state.raysAlpha = 0;
        state.docReopen = 0; state.docDim = 0;
        state.bucketFocus = [0, 0, 0];
        state.scanWave = [-10, 0];
        if (time < 108) {
          // Act 3: The Machine (70..108) - edition-aware cues for Story vs Deep Dive voiceover
          cosmic.starSets.prepare();
          const u = (time - 70) / 38;
          if (isStory) {
            // Aligned to measured ElevenLabs alignment timestamps: s03_01 (0.01..0.17), s03_02 (0.18..0.52), s03_03 (0.53..0.99)
            state.tileOpacity = smooth(0.29, 0.34, u) * (1 - smooth(0.88, 0.96, u)) * 0.52;
            state.tileProgress = clamp((u - 0.32) / 0.52, 0, 1);
            state.reveal = smooth(0.92, 0.98, u);
            starLabel = u < 0.09 ? '~2.0B' : u < 0.29 ? '~426 TB' : u < 0.33 ? '7.075 TB' : u < 0.54 ? '1,788 TILES' : u < 0.67 ? '20 SHARDS' : u < 0.95 ? '~67M' : '46,337';
          } else {
            // c03_01 (0..0.23) -> c03_02 (0.24..0.47) 20 shards + 1,788 -> c03_03 (0.48..0.70) 41,722 -> c03_04 (0.71..1.0) 46,337
            state.tileOpacity = smooth(0.14, 0.26, u) * (1 - smooth(0.72, 0.92, u)) * 0.52;
            state.tileProgress = clamp((u - 0.22) / 0.36, 0, 1);
            state.reveal = smooth(0.56, 0.92, u);
            starLabel = u < 0.24 ? 'GAIA DR4' : u < 0.48 ? '1,788' : u < 0.71 ? '41,722' : '46,337';
          }
          if (u > 0.04 && u < 0.98) infographic = { key: 'machine', u };
        } else if (time < 158) {
          // Act 4: The Sieve (108..158) - aligned to s04_01 (Story, fillSlot:true) and c04_01..05 (Deep Dive)
          const u = (time - 108) / 50;
          state.reveal = 1;
          if (isStory) {
            // Aligned to measured ElevenLabs timestamps of s04_01_story.mp3 (37.84 s, fillSlot:true)
            state.filterKnown = smooth(0.31, 0.56, u);
            state.filterArtefacts = smooth(0.34, 0.46, u);
            state.asteroidOpacity = smooth(0.42, 0.445, u) * (1 - smooth(0.46, 0.50, u));
            state.filterTierA = smooth(0.80, 0.84, u);
            state.filterTierAUnknown = smooth(0.84, 0.90, u);
            starLabel = u < 0.15 ? '46,337' : u < 0.27 ? '10,790' : u < 0.47 ? '6 CHECKS' : u < 0.84 ? '18,322' : '27';
          } else {
            state.filterKnown = smooth(0.05, 0.22, u);
            state.filterArtefacts = smooth(0.22, 0.48, u);
            state.asteroidOpacity = smooth(0.32, 0.38, u) * (1 - smooth(0.44, 0.50, u));
            state.filterTierA = smooth(0.65, 0.74, u);
            state.filterTierAUnknown = smooth(0.80, 0.90, u);
            starLabel = u < 0.46 ? '46,337' : u < 0.67 ? '13,628' : u < 0.82 ? '714' : '27';
          }
          if (u > 0.02 && u < 0.98) infographic = { key: 'sieve', u };
        } else {
          // Act 5: Going Deeper (158..194) - live 3D sieve synced to s05_01 + s05_02 (Story) and c05_01..04 (Deep Dive)
          const u = (time - 158) / 36;
          state.reveal = 1;
          if (isStory) {
            // Stay in documentary shader (mapMode = -1) so the 27 gold beacons, 46,337 reopen,
            // real-cohort spotlights, and calm scan waves actually render (no 50 s blackout).
            state.mapMode = -1;
            state.filterArtefacts = 1;
            state.filterKnown = 1;
            state.filterTierA = 1;
            // Hold 27 gold beacons seamlessly from Act 4 (u < 0.062), then soften them into the reopened 46,337 pool
            state.filterTierAUnknown = 1 - smooth(0.062, 0.16, u) * 0.45;
            state.docReopen = smooth(0.058, 0.118, u);
            // Real-cohort spotlights synced to measured s05_01_story alignment:
            //   0.124..0.147 single-event (27,032), 0.147..0.178 not-a-dip (4,300), 0.178..0.229 Tier B + unclassified (14,291)
            const fSingle = smooth(0.114, 0.130, u) * (1 - smooth(0.142, 0.158, u));
            const fNotDip = smooth(0.140, 0.155, u) * (1 - smooth(0.172, 0.188, u));
            const fGaps   = smooth(0.170, 0.186, u) * (1 - smooth(0.214, 0.232, u));
            state.bucketFocus = [fSingle, fNotDip, fGaps];
            // Two calm outward radial scan waves during the AI-screening / Riemann passage (0.23..0.46),
            // plus one soft ripple during s05_02 ("For the next release, enriching thousands more...", 0.76..0.92).
            if (u >= 0.230 && u <= 0.460) {
              const sw = (u - 0.230) / 0.230;
              const cyc = (sw * 2.0) % 1.0;
              const env = smooth(0.0, 0.08, sw) * (1 - smooth(0.86, 1.0, sw)) * Math.sin(cyc * Math.PI);
              state.scanWave = [cyc * 1.65, env * 0.78];
            } else if (u >= 0.760 && u <= 0.920) {
              const sw = (u - 0.760) / 0.160;
              state.scanWave = [sw * 1.65, Math.sin(sw * Math.PI) * 0.42];
            }
            // Gently glimmer real exploratory candidates in the wake of the scan waves, then release for the s05_02 breath
            state.filterDeep = smooth(0.28, 0.46, u) * (1 - smooth(0.72, 0.78, u)) * 0.42;
            state.filterHighlights = smooth(0.60, 0.68, u);
            // Smooth crossfade from 46,337 cloud into 1,914 -> 217 -> 50 walkable stars;
            // during s05_02, let the surrounding 46,337 cloud shimmer faintly back behind the 50 featured stars.
            const nextBreath = smooth(0.750, 0.805, u) * (1 - smooth(0.895, 0.940, u));
            state.docDim = clamp(smooth(0.425, 0.495, u) - nextBreath * 0.30, 0, 1);
            state.walkableOpacity = smooth(0.425, 0.495, u);
          } else {
            state.mapMode = 0;
            state.filterArtefacts = 1;
            state.filterKnown = 1;
            state.filterTierA = 1 - smooth(0.0, 0.14, u);
            state.filterTierAUnknown = 1 - smooth(0.0, 0.20, u) * 0.45;
            state.filterDeep = smooth(0.08, 0.52, u);
            state.filterHighlights = smooth(0.70, 0.84, u);
            state.walkableOpacity = smooth(0.05, 0.16, u);
          }
          state.raysAlpha = 0;
          const stepKey = isStory
            ? (u < 0.555 ? 'all1915' : u < 0.605 ? 'pixel217' : 'showcase50')
            : (u < 0.25 ? 'all1915' : u < 0.57 ? 'uncat1281' : u < 0.64 ? 'shortlist575' : u < 0.72 ? 'clean410' : 'showcase50');
          if (lastFilmAct5Key !== stepKey) {
            lastFilmAct5Key = stepKey;
            if (stepKey === 'pixel217') {
              cosmic.setWalkableFilter?.(s => !!(s.pixel_verdict && s.pixel_verdict.length));
            } else {
              const sf = FILTER_BY_KEY.get(stepKey);
              cosmic.setWalkableFilter?.(sf ? sf.pred : null);
            }
          }
          // Slightly crisper, non-merging beacons when holding on the 50 featured stars (47 MW in frame + 3 LMC).
          state.walkableSizeScale = stepKey === 'showcase50' ? 0.76 : 1.0;
          if (u > 0.02 && u < 0.97) infographic = { key: 'deep', u };
          starLabel = isStory
            ? (u < 0.062 ? '27' : u < 0.124 ? '46,337' : u < 0.147 ? '27,032' : u < 0.178 ? '4,300' : u < 0.229 ? '14,291' : u < 0.455 ? '46,337' : u < 0.555 ? '1,914' : u < 0.605 ? '217' : '50')
            : (u < 0.12 ? '1,535' : u < 0.25 ? '1,914' : u < 0.57 ? '1,281' : u < 0.64 ? '575' : u < 0.72 ? '410' : '50');
        }
        cosmic.setState(state);
        lens.bloom = 0.24;
        lens.exposure = 0.98;
        lens.sharpness = 0.22;
        lens.uniforms.knee.value = 0.58;
        lens.grade.set(1.02, 1.05, 0, 0.09);
        if (!isStory) addVeil(1 - smooth(70.05, 71.7, time));
        addVeil(smooth(192.3, 193.9, time));
        distKm = d * GALAXY_RADIUS_LY * KM_PER_LY;
        distLabel = 'CAMERA DIST';
        if (hasPrevGal && !isPaused) {
          speedKmS = Math.hypot(cx - prevGalX, cy - prevGalY, cz - prevGalZ) * GALAXY_RADIUS_LY * KM_PER_LY / sec;
        }
        prevGalX = cx; prevGalY = cy; prevGalZ = cz; hasPrevGal = true;
      } else if (time < 242) {
        // ACT 6: The Oddities (3 guided stars in Story mode, 4 pk1895 stars in Deep Dive)
        hasPrevGal = false;
        const act6List = getAct6Cases();
        const slot = act6List.find(s => time >= s.start && time < s.end) || act6List[0];
        const u = (time - slot.start) / (slot.end - slot.start);
        if (activeAct6Id !== slot.id) {
          const wantInit = (slot.morphModel && u >= slot.morphAt) ? slot.morphModel : null;
          activeAct6Id = slot.id;
          activeAct6Morph = wantInit;
          activeAct6MorphInit = true;
          const cs = getCaseById(slot.id);
          if (cs) void openCaseDirect(cs, { fromFilm: true, initialModel: wantInit });
        }
        if (hypotheses && activeCaseObj) {
          // Honest two-beat Oddities reveal: open strictly observational (Step 1), then glide through
          // a soft symmetric starlight dissolve into one competing 3D model (Step 2) with zero camera snap.
          if (!enteringStar && activeCaseObj.id === slot.id && slot.morphModel) {
            const wantMorph = u >= slot.morphAt ? slot.morphModel : null;
            if (!activeAct6MorphInit) {
              activeAct6MorphInit = true;
              if (wantMorph !== activeAct6Morph) {
                activeAct6Morph = wantMorph;
                activeCaseModelOverride = wantMorph;
                casePhaseSnap = true;
                caseFluxInit = false;
                hypotheses.setCase(getEffectiveCase(activeCaseObj), { soft: true });
                hud.setModelOverrideState?.(wantMorph, { fromFilm: true });
              }
            } else if (wantMorph !== activeAct6Morph) {
              activeAct6Morph = wantMorph;
              activeCaseModelOverride = wantMorph;
              caseFluxInit = false;
              hypotheses.setCase(getEffectiveCase(activeCaseObj), { soft: true });
              hud.setModelOverrideState?.(wantMorph, { fromFilm: true });
            }
            // Symmetric dark-space dissolve centered right on slot.morphAt (in before swap, out after swap).
            const mIn = smooth(slot.morphAt - 0.055, slot.morphAt, u);
            const mOut = 1 - smooth(slot.morphAt, slot.morphAt + 0.075, u);
            const mEnv = mIn * mOut;
            if (mEnv > 0.005) addVeil(mEnv * 0.72, 'dark');
          }
          mountScene('hypotheses', hypotheses.scene, { veil: 0 });
          const [w0, w1] = hud.getLcWindow(activeCaseObj);
          const view = docEdition === 'story' && activeCaseObj.id === slot.id ? hud.oddity : null;
          const tSweep = view ? view.advance(u / slot.morphAt)
            : Number.isFinite(slot.tStart) && Number.isFinite(slot.tEnd)
              ? lerp(slot.tStart, slot.tEnd, u)
              : lerp(w0, w1, lerp(0.10, 0.88, u));
          const effSpan = view ? view.end - view.start
            : Number.isFinite(slot.tStart) && Number.isFinite(slot.tEnd)
              ? Math.max(10, slot.tEnd - slot.tStart)
              : Math.max(1, w1 - w0);
          const filmDps = effSpan / Math.max(1, slot.end - slot.start);
          if (!isPaused) caseFoldPhase += sec / FOLD_ORBIT_SEC;
          const ph = clamp((tSweep - w0) / Math.max(1, w1 - w0), 0.002, 0.998);
          casePhase = ph;
          // A separate illustrative pass avoids assigning an orbit to an
          // observed date, or freezing the rings beyond the first crossing.
          const illustration = view && activeCaseModelOverride;
          const modelPhase = illustration ? lerp(.03, .97, clamp((u - slot.morphAt) / (1 - slot.morphAt), 0, 1)) : 0;
          const ev = illustration
            ? { stagePhase: modelPhase, unwrappedPhase: modelPhase, isPeriodic: false, isArc: false, realFlux: null, precessOff: 0 }
            : sampleRealEvent(activeCaseObj, ph, w0, w1, { fromFilm: true, sweepSpan: effSpan, daysPerSec: filmDps, oddity: view });
          const sm = smoothCaseEvent(ev, sec, !!view && (isPaused || !!illustration));
          orbitHintTimer = Math.max(0, orbitHintTimer - sec);
          hypotheses.update(sm.stagePhase, simTime, {
            camera, dimensions, lens, sky,
            still: reduced, approach: false,
            orbitYaw: caseOrbit.yaw, orbitPitch: caseOrbit.pitch, orbitZoom: caseOrbit.zoom,
            orbitHint: (orbitHintTimer > 0 || caseScrubbing) ? 1 : 0,
            pictureScale: caseFromFilm ? hud.filmLayout?.()?.scale : 1,
            realFlux: sm.realFlux,
            precessOff: ev.precessOff,
            isArc: ev.isArc
          });
          hud.updateLightCurve(activeCaseObj, ph, hypotheses.getFluxAt);
          distLabel = 'DISTANCE';
          distKm = activeCaseObj.distLabel;
          starLabel = activeCaseObj.shortId || activeCaseObj.id;
          speedKmS = 0;
        }
        const slotFade = Math.max(1 - smooth(0.0, 0.08, u), smooth(0.92, 1.0, u));
        if (slotFade > 0.005) addVeil(slotFade * 0.90, 'dark');
      } else {
        // ACT 7: Your Turn (242..270), then a gentle 3.2 s pull-out that hands off seamlessly into Free Flight
        mountScene('cosmic', cosmic.scene);
        const u = (time - 242) / 28;
        let cx, cy, cz, d;
        const pPull = finalePullSec >= 0 ? clamp(finalePullSec / FINALE_PULL_DUR, 0, 1) : 0;
        const pe = pPull * pPull * pPull * (pPull * (pPull * 6 - 15) + 10);
        if (pe > 0) {
          const [d0, az0, el0, ax0, ay0, azz0, fov0] = finaleTrack.sample(duration, _row, 0);
          const [px,py,pz,tx,ty,tz]=discoveryView(camera.aspect);
          const dx=px-tx,dy=py-ty,dz=pz-tz;
          d=lerp(d0,Math.hypot(dx,dy,dz),pe);
          const az=lerp(az0,Math.atan2(dx,dz),pe);
          const el=lerp(el0,Math.atan2(dy,Math.hypot(dx,dz)),pe);
          const ax=lerp(ax0,tx,pe),ay=lerp(ay0,ty,pe),azm=lerp(azz0,tz,pe);
          cx=ax+Math.sin(az)*Math.cos(el)*d;
          cy=ay+Math.sin(el)*d;
          cz=azm+Math.cos(az)*Math.cos(el)*d;
          camera.position.set(cx,cy,cz);
          camera.lookAt(_aim.set(ax,ay,azm));
          const lookKeep = 1 - pe;
          if (filmLook.yaw) camera.rotateY(filmLook.yaw * lookKeep);
          if (filmLook.pitch) camera.rotateX(filmLook.pitch * lookKeep);
          camera.fov = lerp(fov0, 52, pe);
          const camLenP = Math.hypot(cx, cy, cz);
          const dSunP = Math.hypot(cx - SOLAR_X, cy - SOLAR_Y, cz - SOLAR_Z);
          camera.near = lerp(clamp(d * 0.008, 0.000002, 0.05), clamp(Math.min(camLenP, dSunP) * 0.006, 0.000002, 0.15), pe);
          camera.far = lerp(Math.max(540, d * 4.2), Math.max(2800, camLenP * 4.5 + 1200), pe);
        } else {
          ({ cx, cy, cz, d } = sampleOrbitTrack(finaleTrack, time, filmLook.yaw, filmLook.pitch));
        }
        curCamX = cx; curCamY = cy; curCamZ = cz;
        const camLen = Math.hypot(cx, cy, cz);
        const camDistToSun = Math.hypot(cx - SOLAR_X, cy - SOLAR_Y, cz - SOLAR_Z);
        aimCamera();
        cosmic.update({
          camX: cx, camY: cy, camZ: cz, time: simTime, camera, dimensions,
          deepFieldGain: pe * freeCosmicWebGain(camLen),
          galaxyOp: lerp(0.86, 0.96, pe),
          galaxyVolume: 1.0,
          galaxyStarGain: lerp(0.92, 1.0, pe),
          localGroupOp: pe * smooth(0.95, 2.15, camLen) * 0.98,
          nebulaeOp: lerp(0.35, 0.78, pe)
        });
        if (lastFilmAct5Key !== null) {
          lastFilmAct5Key = null;
          applyMapFilter(mapFilter);
        }
        cosmic.setState({
          mapMode: 0, reveal: 1, walkableOpacity: smooth(242.5, 245.5, time),
          time: simTime, viewH: dimensions.y,
          gridOpacity: lerp(0.85, 0.65, pe), warpOpacity: 0, tileOpacity: 0,
          asteroidOpacity: 0, contextVisible: false, giantsVisible: false,
          nebulaeOpacity: lerp(0.35, 0.78, pe),
          raysAlpha: 0,
          selectedIdx: -1, hoveredIdx: -1,
          camDistToSun
        });
        sky.set(lerp(0.06 * (1 - smooth(1.2, 3.0, d)), 0.24 * (1 - smooth(1.15, 2.85, camLen)), pe));
        applyCosmicGrade(lerp(0.24, 0.18, pe), lerp(1.0, 0.96, pe));
        if (time >= 243.4 && time <= 269.2) infographic = { key: 'finale', u };
        pinsVisible = false;
        veil = Math.max(veil, 1 - smooth(242.05, 243.9, time));
        distKm = d * GALAXY_RADIUS_LY * KM_PER_LY;
        distLabel = 'FROM CENTER';
        starLabel = docEdition === 'story'
          ? (time < 245.0 ? '50' : time < 248.6 ? '1,915' : '46,337')
          : '46,337';
        if (hasPrevGal && !isPaused) {
          speedKmS = Math.hypot(cx - prevGalX, cy - prevGalY, cz - prevGalZ) * GALAXY_RADIUS_LY * KM_PER_LY / sec;
        }
        prevGalX = cx; prevGalY = cy; prevGalZ = cz; hasPrevGal = true;
      }

      const vp = currentCue ? audio.getVoiceProgress?.('film', currentCue.id) : null;
      const cueProgress = (vp && !vp.ended)
        ? vp.p
        : (currentCue ? clamp((time - currentCue.start) / Math.max(0.25, currentCue.end - currentCue.start), 0, 1) : 0);
      hud.updateTimeline({ time, paused: isPaused, act, cue: currentCue, cueProgress, infographic, stars: cosmic.starSets.drawn, edition: docEdition });
    } else if (mode === 'case') {
      // Dedicated 3D Hypothesis Stage inspection
      actIndex = 5;
      if (hypotheses && activeCaseObj) {
        mountScene('hypotheses', hypotheses.scene, { veil: starArrival >= 0 ? 0 : 1 });
        const [w0, w1] = hud.getLcWindow(activeCaseObj);
        const winSpan = Math.max(1, w1 - w0);
        const playRate = getCasePlayRate(hud.isLcZoomed);
        const daysPerSec = winSpan * playRate;
        const listenPhase=hud.sonificationPhase();
        if(listenPhase!==null)casePhase=listenPhase;
        if (casePhasePlaying) {
          if (casePauseHold > 0) {
            casePauseHold = Math.max(0, casePauseHold - sec);
          } else {
            caseFoldPhase += sec * flow / FOLD_ORBIT_SEC;
            const nextPhase = casePhase + sec * flow * playRate;
            casePlayed += sec * flow * playRate;
            if (nextPhase >= 1) {
              casePhase = nextPhase - 1;
              casePauseHold = 0.45;
              caseLoopWrapped = true;
            } else {
              casePhase = nextPhase;
            }
          }
        }
        // Keyboard flight in case mode: A/D orbit, S pulls back out, W dives in (hold at the closest point to fly past star).
        // Around the black hole at the centre, the next step out leads to the stars that orbit it. One long
        // scroll or a held key must not leave the scene while the view still moves between the two.
        const centreView = activeCaseObj.id === 'SGR_A' && !caseFromFilm ? hypotheses.getStageFocus?.() : null;
        const moving = !!centreView && (hypotheses.isStageMoving() || simTime - stageFocusAt < 1.2);
        for (const key of ['f', 'b']) heldThrough[key] = !!keys[key] && (moving || heldThrough[key]);
        const keyIn = (heldThrough.f ? 0 : keys.f) - (heldThrough.b ? 0 : keys.b);
        const keySide = keys.r - keys.l;
        if (moving && !reduced && centreView === 'orbits' && !dragging && keySide === 0) {
          // The orbits open on the line of sight from Earth, from wherever the visitor looked before.
          const turn = 2 * Math.PI * Math.round(caseOrbit.tYaw / (2 * Math.PI));
          caseOrbit.tYaw = damp(caseOrbit.tYaw, turn, 1.6, sec);
          caseOrbit.tPitch = damp(caseOrbit.tPitch, 0, 1.6, sec);
        }
        if (keySide !== 0) {
          caseAutoTrack = false;
          hud.setPhaseTrackState?.(false);
          caseOrbit.tYaw += keySide * sec * 1.15 * turnPace();
        }
        if (keyIn !== 0) {
          zoomCase(Math.exp(-keyIn * sec * 1.45), 3.6 * caseReach());
          if (keyIn < 0) lastWheelDir = 1;
        }
        orbitHintTimer = Math.max(0, orbitHintTimer - sec);
        const ev = sampleRealEvent(activeCaseObj, casePhase, w0, w1, { fromFilm: false, sweepSpan: winSpan, daysPerSec, scrubbing: caseScrubbing||(!casePhasePlaying&&listenPhase===null) });
        if(!casePhasePlaying&&ev.isPhaseFolded&&listenPhase===null)caseFoldPhase=ev.stagePhase;
        if(casePhasePlaying&&!caseScrubbing&&!casePhaseSnap&&!caseLoopWrapped&&
           casePauseHold<=0&&!activeCaseObj.isContext&&audio.enabled){
          observedFlux=lastG(getRealLc(activeCaseObj),ev.tCur,w0);
        }
        const sm = smoothCaseEvent(ev, sec, caseScrubbing);
        if(!activeCaseObj.isContext&&audio.enabled&&casePhasePlaying)
          caseFlux=hypotheses.getFluxAt(sm.stagePhase)?.g??null;
        // Auto-align 3D camera smoothly to the recorded event when playing & tracking is enabled.
        if (casePhasePlaying && caseAutoTrack && !dragging && !caseScrubbing) {
          const st = activeCaseModelOverride || activeCaseObj.stageType || '';
          const fluxG = sm.realFlux?.g ?? 1.0;
          const depthRef = Math.max(0.04, Math.abs(activeCaseObj.g_depth || 0.12));
          const rawEvMag = clamp(Math.abs(1 - fluxG) / depthRef, 0, 1.1);
          caseEvMagSmooth = sm.snapped ? rawEvMag : damp(caseEvMagSmooth, rawEvMag, 3.2, sec);
          const evMag = caseEvMagSmooth;
          const isBurst = st === 'brightening' || st === 'brightening-outburst' || st === 'be-star-envelope' || st === 'known-emission-star' || st === 'flare-star';
          const isOccult = OBSERVATIONAL_DIP_STAGES.has(st) || st === 'eclipsing-binary' || st === 'known-eclipsing-binary' || WHOLE_SWEEP.has(st) || st === 'exoplanet-transit' || st === 'known-planet-candidate' || st === 'dust-disk' || st === 'dust-cloud' || st === 'plateau-eclipse' || st === 'white-dwarf-debris' || st === 'ringed-companion';
          // Decouple camera sway from stagePhase (52 s serene breath) and hold steady along Gaia's line of sight during a dip.
          const goalYaw = reduced ? 0 : isOccult
            ? Math.sin(simTime * (Math.PI * 2 / 52.0)) * 0.065 * (1.0 - clamp(evMag, 0, 1) * 0.72)
            : isBurst ? Math.sin(simTime * (Math.PI * 2 / 48.0)) * 0.09 : 0;
          const goalPitch = isBurst ? 0.05 : 0;
          const goalZoom = isBurst
            ? 0.96 + 0.10 * clamp(evMag, 0, 1)
            : isOccult
              ? 1.05 - 0.18 * clamp(evMag, 0, 1)
              : 0.96 - 0.08 * clamp(evMag, 0, 1);
          caseOrbit.tYaw = damp(caseOrbit.tYaw, goalYaw, 2.8, sec);
          caseOrbit.tPitch = damp(caseOrbit.tPitch, goalPitch, 2.8, sec);
          caseOrbit.tZoom = damp(caseOrbit.tZoom, goalZoom, 2.6, sec);
        }
        const liveCc = narration.caseCues?.[activeCaseObj.id];
        if (!caseSubText && liveCc && audio.isVoiceSpeaking('case') && audio.activeCueId === liveCc.id) {
          caseSubText = liveCc.subtitle || '';
          caseSubCueId = liveCc.id;
          caseSubStart = simTime;
        }
        if (caseSubText) {
          const vp = caseSubCueId ? audio.getVoiceProgress?.('case', caseSubCueId) : null;
          if (vp?.ended) {
            caseSubText = '';
            hud.setCaseSubtitle('');
            hud.storyTold?.(activeCaseObj.id);
          } else if (vp) {
            hud.setCaseSubtitle(...liveCc?.lines ? spokenLine(liveCc.lines, vp.at) : [caseSubText, vp.p]);
          } else if (liveCc?.lines) {
            // These words belong to the voice. Without sound they stand in the panel only.
            caseSubText = '';
            hud.setCaseSubtitle('');
          } else {
            const estDur = Math.max(4.5, caseSubText.length / 15.5);
            const p = (simTime - caseSubStart) / estDur;
            if (p >= 1.08) { caseSubText = ''; hud.setCaseSubtitle(''); }
            else hud.setCaseSubtitle(caseSubText, clamp(p, 0, 0.999));
          }
        }
        const studyLayout = activeCaseObj?.isContext || caseFromFilm ? null : hud.studyLayout?.();
        hypotheses.update(sm.stagePhase, simTime, {
          camera, dimensions, lens, sky, studyLayout, pictureScale: studyLayout?.scale,
          still: reduced, open: caseFromFilm ? null : movingIn(hud.openArea?.()), approach: !caseFromFilm, transit: starArrival >= 0 || !!hop,
          orbitYaw: caseOrbit.yaw, orbitPitch: caseOrbit.pitch, orbitLook: caseOrbit.look, orbitZoom: caseOrbit.zoom * hypotheses.getStageZoom(),
          orbitHint: (orbitHintTimer > 0 || caseScrubbing) ? 1 : 0,
          realFlux: sm.realFlux,
          precessOff: ev.precessOff,
          isArc: ev.isArc,
          bare: caseBare && !caseFromFilm
        });
        drawArrival();
        if (hop && hop.sec > HOP_AWAY - .35) leadOn(hypotheses.scene, .94 * smooth(HOP_AWAY - .35, HOP_AWAY, hop.sec), [ORIGIN, starColour(activeCaseObj), .022, smooth(HOP_AWAY - .35, HOP_AWAY - .12, hop.sec)]);
        const effSt = activeCaseModelOverride || activeCaseObj.stageType || '';
        const isArtCase = !!activeCaseObj.is_artefact || effSt === 'instrument-artefact' || effSt === 'artefact-epsl';
        if (!caseFromFilm && !isArtCase && ev.realFlux) {
          const fmtRate = (d) => d >= 10 ? `${Math.round(d)} d` : d >= 1 ? `${d.toFixed(1)} d` : `${Math.max(1, Math.round(d * 24))} h`;
          const perStr = ev.periodDays ? `P = ${ev.periodDays >= 20 ? ev.periodDays.toFixed(1) : ev.periodDays.toFixed(2)} d` : '';
          let rateNote = '';
          if (!casePhasePlaying) {
            rateNote = ev.isArc ? 'Paused · Illustrative arc (not to scale)'
              : perStr ? `Paused · ${perStr} (not to scale)` : 'Paused';
          } else if (ev.isPhaseFolded && perStr) {
            rateNote = `Phase-folded · 1 orbit = ${FOLD_ORBIT_SEC} s (${perStr}) · not to scale`;
          } else if (ev.isArc) {
            rateNote = `1 s = ${fmtRate(daysPerSec)} · Illustrative arc (not to scale)`;
          } else if (ev.isPeriodic && perStr) {
            rateNote = `1 s = ${fmtRate(daysPerSec)} · ${perStr} (not to scale)`;
          } else if (ev.isPeriodic) {
            rateNote = `1 s = ${fmtRate(daysPerSec)} · Illustrative orbit (not to scale)`;
          } else {
            rateNote = `1 s = ${fmtRate(daysPerSec)}`;
          }
          hud.setCaseRateNote?.(rateNote);
        } else {
          hud.setCaseRateNote?.('');
        }
        hud.updateLightCurve(activeCaseObj, casePhase, hypotheses.getFluxAt);
        hud.setNearStar?.(!caseFromFilm && hypotheses.isNearStar());
        distKm = activeCaseObj.distLabel;
        distLabel = 'DISTANCE';
        starLabel = activeCaseObj.shortId || activeCaseObj.id;
        speedKmS = 0;

        // Pulling back in Explore returns to this star's own neighbourhood.
        if (moving) caseOrbit.tZoom = clamp(caseOrbit.tZoom, 0.62, 1.5);
        if (centreView === 'close' && caseOrbit.tZoom > 1.85 && caseOrbit.zoom > 1.6) {
          focusStage('orbits');
        } else if (centreView === 'orbits' && caseOrbit.tZoom < 0.52 && caseOrbit.zoom < 0.6) {
          focusStage('close');
        } else if (!caseFromFilm && !hop && !moving && caseOrbit.tZoom > 1.85 * caseReach() && caseOrbit.zoom > 1.92 * caseReach()) {
          const outF = smooth(1.95, 2.75, caseOrbit.zoom / caseReach());
          veil = Math.max(veil, outF * 0.88);
          // The bar states the height of the orbit view, so its field stays as it is.
          if (centreView !== 'orbits') camera.fov = (camera.fov || 42) + outF * 12;
          if (caseOrbit.zoom >= 2.68 * caseReach() && (lastWheelDir > 0 || keys.b && !heldThrough.b)) {
            leaveCase(activeCaseObj);
          }
        }
        // Holding W straight past the star cleanly exits right back out into the Milky Way.
        // Where a surface lies below, the closest point is held for a moment first.
        const nearest = caseNear(), dwell = nearest < 0.48 ? 1.4 : 0;
        if (!caseFromFilm && !moving && centreView !== 'orbits' && keys.f && !heldThrough.f && caseOrbit.zoom <= (dwell ? nearest * 1.08 : 0.58)) {
          caseFlyPastTimer += sec;
          const passF = smooth(dwell + 0.10, dwell + 0.62, caseFlyPastTimer);
          veil = Math.max(veil, passF * 0.92);
          camera.fov = (camera.fov || 42) + passF * 16;
          if (caseFlyPastTimer >= dwell + 0.62) {
            leaveCase(activeCaseObj, { flyPast: true });
          }
        } else {
          caseFlyPastTimer = Math.max(0, caseFlyPastTimer - sec * 3.0);
        }
      }
    } else if (mode === 'free') {
      // Scale-aware exponential Free Flight across any domain
      actIndex = 6;
      let base = 0.2, near = 0.001, far = 1400;
      let webTravel = 0, approachLimit = Infinity;
      let bodies = [];
      let kmPerUnit = GALAXY_RADIUS_LY * KM_PER_LY;
      if (freeDomain === 'solar' && solar) {
        mountScene('solar', solar.scene, { veil: dawn >= 0 ? 0 : 1 });
        drawDawn(sec, solar.scene, solar.sunPos);
        const ctx = { camera, lens, glare, sky, dimensions, galToEcliptic: GAL_TO_ECLIPTIC_QUAT, portrait: 0, lights: null, free: true };
        solar.update(0.45, simTime, ctx);
        lights = ctx.lights;
        bodies = solar.bodies || [];
        let dMin = Infinity;
        for (const b of bodies) {
          const pad = Math.max(0.06, b.r * 0.25);
          dMin = Math.min(dMin, Math.max(pad, freePos.distanceTo(b.c) - b.r));
        }
        base = clamp(dMin * 0.42, 0.08, 620);
        near = clamp(dMin * 0.005, 0.002, 0.45);
        far = Math.max(9500, freePos.length() * 2.8 + 4500);
        const rSunNow = solar.sunPos ? freePos.distanceTo(solar.sunPos) : Math.hypot(freePos.x, freePos.y, freePos.z + 205.0);
        kmPerUnit = solar.localKmPerUnit ? solar.localKmPerUnit(rSunNow) : 1_300_000;
        distLabel = 'FROM SUN';
        distKm = (solar.radiusToAu ? solar.radiusToAu(rSunNow) : rSunNow / 151) * KM_PER_AU;
        starLabel = 'SOLAR';
      } else if (freeDomain === 'earthGaia' && earthGaia) {
        mountScene('earthGaia', earthGaia.scene, { veil: dawn >= 0 ? 0 : 1 });
        drawDawn(sec, earthGaia.scene, null);
        const ctx = { camera, lens, glare, sky, portrait, lights: null, free: true };
        const info = earthGaia.update(0.68, simTime, ctx);
        earthPinsFade = info?.europeFade ?? 0;
        bodies = earthGaia.bodies || [];
        let dMin = Infinity;
        for (const b of bodies) {
          const pad = Math.max(0.03, b.r * 0.15);
          dMin = Math.min(dMin, Math.max(pad, freePos.distanceTo(b.c) - b.r));
        }
        base = clamp(dMin * 0.36, 0.025, 14);
        near = clamp(dMin * 0.004, 0.0005, 0.05);
        far = Math.max(120, freePos.length() * 4 + 60);
        kmPerUnit = 6378.137;
        distLabel = 'FROM EARTH';
        distKm = info?.distToEarthKm ?? (Math.max(0, freePos.length() - 1) * kmPerUnit);
        starLabel = 'L2 / EARTH';
      } else {
        mountScene('cosmic', cosmic.scene, { veil: leaving || hop || freeGlide?.hop ? 0 : 1 });
        // A flight and a chosen galaxy ask for the size of a body on this screen.
        camera.fov = 52;
        aimCamera();
        const radius = freePos.length();
        let dMin = radius;
        // Virgo and all local landmarks lie within 60 units. Beyond 112
        // none affects the clipping plane or the fully blended web speed.
        if (freeGlide || radius < 112) {
          const dSun = Math.hypot(freePos.x - SOLAR_X, freePos.y - SOLAR_Y, freePos.z - SOLAR_Z);
          dMin = Math.min(radius, dSun);
          const dVirgo = Math.max(8.0, Math.hypot(freePos.x-virgo.x,freePos.y-virgo.y,freePos.z-virgo.z));
          dMin = Math.min(dMin, dVirgo);
          for (let i = 0; i < ESA_CONTEXT.length; i++) {
            const lm = ESA_CONTEXT[i];
            if (lm.x == null) continue;
            const floor = lm.kind === 'galaxy' ? .06 : .025;
            const dl = Math.max(floor, Math.hypot(freePos.x - lm.x, freePos.y - lm.y, freePos.z - lm.z));
            if (dl < dMin) dMin = dl;
          }
          if (dMin<90) for(const g of NEIGHBOURS.values()){
            if(g.kpc)dMin=Math.min(dMin,Math.max(.009,freePos.distanceTo(g.centre)));
          }
        }
        if(focusNebula||locatedStar){
          const h=focusNebula||locatedStar;
          dMin=Math.min(dMin,Math.max(focusNebula?focusNebula.widthUnits*.38:.00032,
            Math.hypot(freePos.x-h.x,freePos.y-h.y,freePos.z-h.z)));
        }
        if (!freeGlide) webTravel = smooth(68, 112, radius) * smooth(16, 38, dMin);
        if(chart.current)dMin=Math.min(dMin,chartReach());
        base = clamp(dMin * 0.40, chart.current?1e-10:focusNebula?.000001:locatedStar?.00024:.004,720);
        if (webTravel > 0) base = lerp(base, Math.min(720, radius * .74), webTravel);
        // Only a selected or deliberately sighted galaxy affects travel.
        // Leave unmarked survey points out of the speed calculation.
        // Keep the first lesson on the current line of sight. A stray hover
        // over another galaxy must not steer a beginner away from the disc.
        if (!hud.flightPractice) courseKeys();
        const localTarget=course&&!course.home&&course.target.local?course.target:null;
        const candidate = localTarget||chart.aim?.current;
        let target = chart.current;
        if (!target && candidate) {
          // The picker records forward motion at the end of the frame.
          // Protect the first step, including a retreat from a close view.
          const entering = candidate.centred && keys.f && !keys.b;
          const localReach = candidate.radius * (candidate.centred ? 12 : 2);
          if (localTarget || candidate.aligned || entering || freePos.distanceToSquared(candidate.centre) <= localReach * localReach) {
            target = candidate;
            if (freeVel.lengthSq() === 0) freeBaseSmooth = -1;
          }
        }
        // On return from the web, shed only excess momentum above the
        // highest local setting, four times the base with triple boost.
        if (!target && radius < 112) approachLimit = 12 * base;
        if (!freeGlide && target) {
          const nuclear = target.record.nucleus;
          const towards = freeVel.dot(_tmp.subVectors(target.centre, freePos));
          const distance = _tmp.length();
          const size = target.radius * (nuclear ? .00195 : 1);
          const {reach,outer,cruise,coast,floor,limit} = flightSpeed.sample(distance,size,sec,
            keys.f||keys.b ? freeHoldSec : 0,towards<0,freeMul*freeBoostSmooth,nuclear?.00009/.00195:.22);
          if(localTarget)base=Math.max(base,.4*reach);
          // A sightline across the map can pass through the Local Group.
          // Stay at survey speed only along that bearing, away from close views.
          if (towards > 0 && outer > 0 && dMin > 2) {
            const range = target.centre.length();
            const aimed = smooth(.97, .999, towards / (distance * freeVel.length()));
            const route = aimed * smooth(68, 112, range) * smooth(2, 8, dMin);
            webTravel = Math.max(webTravel, route);
            base = Math.max(base, Math.min(720, range * .74) * route);
          }
          // A deliberate survey course can pass close to Virgo in the
          // compressed map. A foreground landmark in the linear scene has
          // no bearing on the distance to the chosen catalogue row.
          if (target.approaching && towards > 0 && outer > 0) {
            base = Math.max(base, Math.min(720, reach * 1.4) * cruise);
            webTravel = Math.max(webTravel, cruise);
          }
          base = Math.max(Math.min(base,coast),Math.min(720,floor));
          webTravel *= outer;
          approachLimit = limit;
          if(course&&!course.home&&courseDistance(course)<-2*course.size){
            const cap=course.exit*2;
            base=Math.min(base,cap);
            approachLimit=Math.min(approachLimit,cap*Math.max(1,freeMul*freeBoostSmooth));
          }
        }
        near = clamp(dMin * 0.006, focusNebula?0.0000003:0.000002, 0.15);
        far = Math.max(2800, freePos.length() * 4.5 + 1200);
      }

      const hasMoveKey = !!(keys.f || keys.b || keys.l || keys.r || keys.u || keys.d);
      const wasGliding = !!freeGlide;
      _prevFreePos.copy(freePos);
      if (hasMoveKey) {
        if(freeGlide?.handover||chart.waiting)stopHere();
        releaseDiscoveryView();
        if (freeGlide) {
          cancelPassage();
          const hadSolarTarget = !!freeGlide.focusOnArrive;
          freeGlide = null;
          if (hadSolarTarget) clearSolarFocus();
        }
        if (solarFocus) clearSolarFocus();
      }
      if (freeGlide) {
        if (freeGlide.trackKey && freeDomain === 'solar' && solar?.getBodyView) {
          const live = solar.getBodyView(freeGlide.trackKey);
          if (live) {
            freeGlide.toPos.set(live.pos[0], live.pos[1], live.pos[2]);
            _aim.set(live.target[0], live.target[1], live.target[2]);
            _gMat.lookAt(freeGlide.toPos, _aim, _up);
            freeGlide.toQ.setFromRotationMatrix(_gMat);
            freeGlide.facing?.copy(_aim);
          }
        }
        freeGlide.elapsed += sec;
        const u = clamp(freeGlide.elapsed / freeGlide.duration, 0, 1);
        const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        if (freeGlide.hop) {
          const go = clamp((u - .12) / .88, 0, 1), {x, y, z} = freeGlide.inspect;
          freePos.lerpVectors(freeGlide.fromPos, freeGlide.toPos, go * go * go * (go * (go * 6 - 15) + 10));
          _gMat.lookAt(freePos, _aim.set(x, y, z), _up);
          _gQuatCur.copy(freeGlide.fromQ).slerp(_gQuatB.setFromRotationMatrix(_gMat), smooth(.05, .36, u));
          freeEuler.setFromQuaternion(_gQuatCur, 'YXZ'); freeEuler.z = 0;
        }
        else if (freeGlide.aim) {
          sampleFlight(freeGlide,u,freePos,freeEuler);
          advanceTransfer(freeGlide,u);
        } else {
          if (freeGlide.facing) {
            // First the view turns to the place, then it grows evenly: the distance shrinks by the same share in every moment.
            const place = freeGlide.facing, a = Math.max(1e-6, freeGlide.fromPos.distanceTo(place)), b = Math.max(1e-6, freeGlide.toPos.distanceTo(place)), go = smooth(.08, 1, u);
            // On a curve around the place, so that it stays in view and nobody flies through it to its lit side.
            const {fromPos: p, toPos: q} = freeGlide, side = smooth(.12, 1, u), az = Math.atan2(p.x - place.x, p.z - place.z), el = Math.asin(clamp((p.y - place.y) / a, -1, 1));
            const round = Math.atan2(q.x - place.x, q.z - place.z) - az, up = lerp(el, Math.asin(clamp((q.y - place.y) / b, -1, 1)), side), way = az + Math.atan2(Math.sin(round), Math.cos(round)) * side, far = a * Math.pow(b / a, go);
            freePos.set(place.x + far * Math.cos(up) * Math.sin(way), place.y + far * Math.sin(up), place.z + far * Math.cos(up) * Math.cos(way));
            _gMat.lookAt(freePos, place, _up);
            _gQuatCur.copy(freeGlide.fromQ).slerp(_gQuatB.setFromRotationMatrix(_gMat), smooth(0, .42, u)).slerp(freeGlide.toQ, smooth(.8, 1, u));
          } else {
            freePos.lerpVectors(freeGlide.fromPos, freeGlide.toPos, e);
            _gQuatCur.copy(freeGlide.fromQ).slerp(freeGlide.toQ, e);
          }
          freeEuler.setFromQuaternion(_gQuatCur, 'YXZ');
          freeEuler.z = 0;
        }
        freeVel.set(0, 0, 0);
        freeHoldSec = 0; freeBaseSmooth = -1;
        camera.quaternion.setFromEuler(freeEuler);
        if (u >= 1) {
          const arriveKey = freeGlide.focusOnArrive || null;
          const inspect=freeGlide.inspect,initialModel=freeGlide.model,kind=freeGlide.arrival,returnView=freeGlide.returnView,{into,then}=freeGlide;
          freeGlide=null;
          if(returnView)restoreView(returnView);
          else if(into){
            landing=SUN_POINT;
            void goFreeStop(into,{...then,arrived:true}).finally(()=>landed(SUN_POINT));
          }
          else if(inspect){
            capturePreCaseReturn();
            landing=inspect;
            void openCaseDirect(inspect.caseObj,{arrival:kind,initialModel,fromPoint:true}).finally(()=>landed(inspect));
          }else arrival=kind;
          if (arriveKey && freeDomain === 'solar') {
            enterSolarFocusFromPose(arriveKey);
          }
        }
      } else if (solarFocus && freeDomain === 'solar' && solar?.getBodyWorldPos) {
        // Locked, damped spherical orbit around the focused planet, moon, or spacecraft (co-orbits smoothly!).
        const wp = solar.getBodyWorldPos(solarFocus.key, _aim);
        if (wp) {
          const k = 1 - Math.exp(-sec * 10.5);
          solarFocus.az = lerp(solarFocus.az, solarFocus.tAz, k);
          solarFocus.el = lerp(solarFocus.el, solarFocus.tEl, k);
          solarFocus.dist = lerp(solarFocus.dist, solarFocus.tDist, k);
          const ce = Math.cos(solarFocus.el);
          freePos.set(
            wp.x + solarFocus.dist * ce * Math.sin(solarFocus.az),
            wp.y + solarFocus.dist * Math.sin(solarFocus.el),
            wp.z + solarFocus.dist * ce * Math.cos(solarFocus.az)
          );
          _gMat.lookAt(freePos, wp, _up);
          camera.quaternion.setFromRotationMatrix(_gMat);
          freeEuler.setFromQuaternion(camera.quaternion, 'YXZ');
          freeEuler.z = 0;
          freeVel.set(0, 0, 0);
          freeHoldSec = 0; freeBaseSmooth = -1;
          near = Math.min(near, clamp((solarFocus.dist - solarFocus.worldR) * 0.06, 0.0004, 0.25));
          far = Math.max(far, solarFocus.dist * 12 + 4500);
        } else {
          clearSolarFocus();
        }
      } else {
        // Gentle co-orbit station-keeping while parked next to a moving moon (released on WASD or leaving solar).
        if (freeFollow && freeDomain === 'solar' && solar?.getBodyWorldPos) {
          if (hasMoveKey) {
            freeFollow = null;
          } else {
            const cur = solar.getBodyWorldPos(freeFollow.key, _tmp);
            if (cur) {
              freePos.add(cur).sub(freeFollow.lastPos);
              freeFollow.lastPos.copy(cur);
            }
          }
        }
        // Keep taps small. Sustained input reaches cruising speed sooner
        // on the compressed map without changing the controls near home.
        if (hasMoveKey) freeHoldSec = Math.min(2.6, freeHoldSec + sec);
        else freeHoldSec = Math.max(0, freeHoldSec - sec * 6.0);
        const holdRamp = lerp(.32 - .16 * webTravel, 1, smooth(0, 1.9 - 1.15 * webTravel, freeHoldSec));
        freeBoostSmooth = damp(freeBoostSmooth, keys.boost ? 3.0 : 1.0, keys.boost ? 4.2 : 8.0, sec);
        const previousBase = freeBaseSmooth;
        freeBaseSmooth = freeBaseSmooth < 0
          ? base
          : damp(freeBaseSmooth, base, base < freeBaseSmooth ? 9.5 : 3.2, sec);
        // Leaving a tiny model can change the scale by several orders of
        // magnitude. Bound the rise until the usual damping takes over.
        if (freeDomain === 'cosmic' && previousBase > 0 && base > previousBase * 2) {
          freeBaseSmooth = Math.min(freeBaseSmooth, previousBase * Math.exp(4.5 * sec));
        }
        const spd = freeBaseSmooth * holdRamp * freeMul * freeBoostSmooth;
        if(course)steerCourse(sec);
        camera.quaternion.setFromEuler(freeEuler);
        if(course&&!course.home)_fwd.copy(course.ray);
        else _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
        _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _move.set(0, 0, 0)
          .addScaledVector(_fwd, keys.f - keys.b)
          .addScaledVector(_right, keys.r - keys.l)
          .addScaledVector(_up, keys.u - keys.d);
        if (course?.home && keys.b) _move.setScalar(0);
        if (_move.lengthSq() > 1e-6) _move.normalize().multiplyScalar(spd);
        freeVel.lerp(_move, 1 - Math.exp(-sec * (hasMoveKey ? 5.2 : 9.5)));
        if (approachLimit < Infinity && freeVel.lengthSq() > approachLimit * approachLimit) {
          freeVel.setLength(approachLimit);
        }
        if(!hasMoveKey&&freeDomain==='cosmic'&&freeVel.lengthSq()<base*base*1e-10)freeVel.setScalar(0);
        freePos.addScaledVector(freeVel, sec);
        if(course?.back&&!course.home&&courseDistance(course)>=course.distance*(1-1e-8))arriveHome(course);
      }
      for (const b of bodies) {
        _tmp.subVectors(freePos, b.c);
        const d = _tmp.length();
        if (d < b.r && d > 1e-6) freePos.copy(b.c).addScaledVector(_tmp, b.r / d);
      }
      camera.position.copy(freePos);
      camera.fov = 52;
      // After a deliberate visit, release a hidden model on the far
      // side or as soon as the catalogue point fully replaces it.
      if(freeDomain==='cosmic'&&chart.current&&!freeGlide&&!wasGliding&&!chart.waiting){
        const s=chart.current;
        _tmp.subVectors(s.centre,freePos);
        const distSq=_tmp.lengthSq(),size=s.radius*(s.record.nucleus?.00195:1);
        const edge=1.38*dimensions.y*.5*camera.projectionMatrix.elements[5]*s.radius;
        if(distSq>edge*edge||distSq>4*size*size&&_tmp.dot(_fwd.set(0,0,-1).applyQuaternion(camera.quaternion))<0){
          chart.clear();
          freeStopKey='web';
          hud.setActiveFreeStop?.('web');
        }
      }
      const closeGalaxy=freeDomain==='cosmic'&&(chart.current||chartAim.current);
      camera.near = closeGalaxy
        ? Math.min(near,Math.max(closeGalaxy.radius*1e-6,chartReach(closeGalaxy)*.002)) : near;
      camera.far = far;
      _freeStepDir.subVectors(freePos, _prevFreePos);
      const stepUnits = _freeStepDir.length();
      if (stepUnits && hasMoveKey && !wasGliding && hud.flightPractice) {
        hud.flightPractice.travel(_freeStepDir.dot(_fwd) / Math.max(.044, freePos.length()));
      }
      // Scale travel against the same local speed used by the controls.
      // Station keeping beside a moving planet does not count as a flight.
      if(audio.enabled){
        flightScale=freeDomain==='cosmic'
          ?.24+.30*smooth(.05,2.1,freePos.length())+.24*smooth(3,56,freePos.length())+.22*smooth(75,500,freePos.length())
          :freeDomain==='solar'?.16:.06;
        if(wasGliding||hasMoveKey||freeVel.lengthSq()>0){
          const relative=stepUnits/(sec*Math.max(base,1e-8));
          flightMotion=Math.min(1,Math.log1p(relative)*.48);
          if(motionYaw!==null){
            const dy=motionYaw-freeEuler.y;
            flightTurn=clamp(Math.atan2(Math.sin(dy),Math.cos(dy))/(sec*1.6),-1,1);
          }
        }
      }
      motionYaw=freeEuler.y;
      if (freeDomain === 'solar' && solar) {
        const rSunPost = solar.sunPos ? freePos.distanceTo(solar.sunPos) : Math.hypot(freePos.x, freePos.y, freePos.z + 205.0);
        kmPerUnit = solar.localKmPerUnit ? solar.localKmPerUnit(rSunPost) : kmPerUnit;
        distKm = (solar.radiusToAu ? solar.radiusToAu(rSunPost) : rSunPost / 151) * KM_PER_AU;
        const isStationKeeping = (!!freeFollow || !!solarFocus) && !hasMoveKey && !wasGliding;
        speedKmS = isStationKeeping ? 0 : (stepUnits / Math.max(1e-4, sec)) * kmPerUnit;
        const speedAuS = speedKmS / KM_PER_AU;
        if (stepUnits > 1e-4) _freeStepDir.divideScalar(stepUnits);
        const targetSolarFov = 52 + smooth(0.65, 6.5, speedAuS) * 6.0;
        solarFovSmooth = damp(solarFovSmooth, targetSolarFov, 4.5, sec);
        camera.fov = solarFovSmooth;
        solar.updateStreaks?.(camera, _freeStepDir, speedAuS);
        // Seamless exit portal: flying outward past the outer heliopause (~4950 u, well past Voyager 1) glides back to the Milky Way.
        const rSunPrev = solar.sunPos ? _prevFreePos.distanceTo(solar.sunPos) : rSunPost;
        if (!freeGlide && !solarFocus && hasMoveKey && rSunPost > 4950 && rSunPost > rSunPrev + 0.01) {
          void goFreeStop('sun_gal');
        }
      } else {
        speedKmS = freeVel.length() * kmPerUnit;
      }
      curCamX = freePos.x; curCamY = freePos.y; curCamZ = freePos.z;
      if (freeDomain === 'cosmic') {
        if(chart.current)chart.current.passageGain=chartModelGain(freeGlide,chart.current.passageGain,sec);
        const radius = freePos.length();
        // Whoever has flown away from a visited star by hand is in the Milky Way again, with its rings, its lines and its choice of stars.
        if(locatedStar&&!freeGlide&&!sightline&&freePos.distanceToSquared(_tmp.set(locatedStar.x,locatedStar.y,locatedStar.z))>.2){
          locatedStar=null;
          if(/^(?:located$|find:|visit:)/.test(freeStopKey)){freeStopKey=null;hud.setActiveFreeStop?.('galaxy')}
        }
        scaleInfo=scaleState(curCamX,curCamY,curCamZ,freeStopKey,realGalaxiesVisible||!!chart.current||!!chartAim.model||!!chartAim.current?.aligned,!!freeGlide);
        hideSpeed=scaleInfo.compressed||scaleInfo.blend||!!freeGlide;
        distLabel=scaleInfo.label;
        starLabel=realGalaxiesVisible?'SURVEY':scaleInfo.beyond?'OVERVIEW':scaleInfo.compressed?'COSMIC MAP':
          radius>10?'LOCAL GROUP':sightline?'DIRECTION':locatedStar?'GAIA':'MILKY WAY';
        // A selected satellite can sit in front of our Galactic disc.
        // Identify the destination independently of the camera's radius.
        if (focusNebula) starLabel = focusNebula.shortId || focusNebula.publicId || 'NEBULA';
        else if (focusNeighbour) starLabel = focusNeighbour.id === 'SGR_D' ? 'Sgr Dwarf' :
          focusNeighbour.name.length <= 13 ? focusNeighbour.name : focusNeighbour.id;
        else if (freeStopKey === 'observable') starLabel = 'UNIVERSE';
        const freeDistToSun = Math.hypot(curCamX - SOLAR_X, curCamY - SOLAR_Y, curCamZ - SOLAR_Z);
        distKm=scaleInfo.compressed||scaleInfo.blend?scaleInfo.text:freeDistToSun*kmPerUnit;
        // First decide which stars are on screen, then work out the light of everything else from that. One time for the whole frame.
        const starNow=performance.now()/1000;
        cosmic.starSets.decide({x:curCamX,y:curCamY,z:curCamZ},starNow);
        aimCamera();
        cosmic.update({
          camX: curCamX, camY: curCamY, camZ: curCamZ, time: simTime, camera, dimensions,
          localView:!scaleInfo.compressed, explore: true, cssHeight:stage.height,
          // Real stars and generated points are never on screen together. Behind real stars the model is a dimmed map.
          galaxyOp: 0.96*cosmic.starSets.model(starBackdrop), galaxyVolume: 1.0, galaxyStarGain: cosmic.starSets.computed,
          // The neighbours take over where the measured sky, which shows them too, ends.
          localGroupOp: (1 - skyVeil(freeDistToSun)) * 0.98,
          // The neighbour galaxies keep their light beside real stars, but not their generated points.
          neighbourPoints: cosmic.starSets.points,starNow,
          nebulaeOp: .78
        });
        // A plot of the solar neighbourhood should not look like a second galactic nucleus.
        // The full selection shows with a chosen kind of star and on approach.
        const neighbourhood = realGalaxiesVisible?0:1 - smooth(0.06, 0.33, freeDistToSun);
        const pointGain=realGalaxiesVisible?0:Math.max(locatedStar?.index>=0&&freePos.distanceToSquared(_tmp.set(locatedStar.x,locatedStar.y,locatedStar.z))<.2?1:0,1-smooth(2.8,4.1,freeDistToSun));
        const showSets=!realGalaxiesVisible&&!focusNebula&&!locatedStar&&!sightline&&radius<3.9;
        const guides=showSets?smooth(8.5,3.2,radius)*smooth(.02,.2,freeDistToSun):0;
        ringLight=fadeGuide(ringLight,rings?guides:0,sec);
        warpLight=fadeGuide(warpLight,discWarp?.92*guides:0,sec);
        guidesFading=ringLight!==(rings?guides:0)||warpLight!==(discWarp?.92*guides:0);
        warpLegendVisible=warpLight>.3;
        // Elsewhere real stars can still be behind a nebula, a star or a direction in the sky. Then one line with number and rule stays.
        showStarSets(showSets?'full':!realGalaxiesVisible&&cosmic.starSets.shown?'short':'');
        cosmic.setState({
          mapMode: 0, reveal: .12 * neighbourhood * cosmic.starSets.computed, walkableOpacity: pointGain,
          selectedIdx:locatedStar?.index??-1,hoveredIdx:-1,walkableSizeScale: .32, gridOpacity: ringLight, warpOpacity: warpLight, tileOpacity: 0,
          asteroidOpacity: 0,
          raysAlpha: 0,
          contextVisible: false,
          giantsVisible: false,
          nebulaeOpacity: realGalaxiesVisible?0:.78,
          realGalaxiesVisible,
          camDistToSun: freeDistToSun
        });
        drawPassage(sec);
        // Fade the inside-out Milky Way skybox smoothly to 0 once leaving our galaxy into the Cosmic Web
        sky.set(realGalaxiesVisible?0:.64*skyVeil(freeDistToSun));
        applyCosmicGrade(0.18, 0.96);
        pinsVisible = hud.exploreLabels && !freeGlide && !sightline && !chart.current;

        // Intentional Free-Flight dive: ONLY while actively flying forward (never backward/coasting/strafing),
        // with the star dead-ahead inside a tight ~10 deg cone (dot > 0.985) and after global exit cooldown.
        _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const movingForward = keys.f > 0 && keys.b === 0 && freeVel.dot(_fwd) > 0.001;
        if (!realGalaxiesVisible && reenterCooldown <= 0 && !enteringStar && movingForward && freePos.length() < 2.2) {
          let nearBest = null, nearD = 0.008;
          const checkFree = (entry) => {
            // Only nearby stars need the exact distance, filter and cone tests.
            if (!entry) return;
            const dx = entry.x - curCamX;
            if (Math.abs(dx) >= nearD) return;
            const dy = entry.y - curCamY, dz = entry.z - curCamZ;
            if (Math.abs(dy) >= nearD || Math.abs(dz) >= nearD) return;
            const d = Math.hypot(dx, dy, dz);
            if (d >= nearD || d < 1e-6) return;
            const dot = (dx * _fwd.x + dy * _fwd.y + dz * _fwd.z) / d;
            if (dot < 0.985) return; // outside ~10 deg forward crosshair cone
            nearD = d;
            nearBest = entry;
          };
          const list = getActivePickList();
          for (let i = 0; i < list.length; i++) checkFree(list[i]);
          checkFree({ index: -2, caseObj: SUN_LANDMARK, x: SUN_LANDMARK.x, y: SUN_LANDMARK.y, z: SUN_LANDMARK.z });
          if (nearBest) {
            capturePreCaseReturn();
            audio.playSfx('warpIn');
            void openCaseDirect(nearBest.caseObj, { fromFilm: false, arriveZoom: 2.05, delayFocusMs: 1150 });
          }
        }
      } else {
        sky.set(0.65);
        showStarSets('');
      }
    }

    settleLens(sec);
    camera.fov += hopWide();
    camera.fov = fitVerticalFov(camera.fov, camera.aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (mode === 'film' && caseFromFilm && activeSceneKey === 'hypotheses')composeStar(hud.filmLayout?.());
    else if(mode==='case'&&activeSceneKey==='hypotheses'&&activeCaseObj){
      composeStar(activeCaseObj.isContext?hypotheses.getStageFrame():movingIn(hud.studyLayout?.()),hypotheses.getComposePoint?.());
    }
    sky.update(camera);

    // Stage tracks the canvas CSS size and camera aspect together on resize.
    // Keep clientWidth rounding without forcing layout after HUD writes.
    const cw = Math.round(stage.width), ch = Math.round(stage.height);
    if (pinsVisible) {
      const isFreeCosmic = mode === 'free' && freeDomain === 'cosmic';
      const camR = Math.hypot(curCamX, curCamY, curCamZ);
      const dToSun=Math.hypot(curCamX-SOLAR_X,curCamY-SOLAR_Y,curCamZ-SOLAR_Z);
      const nearSun = dToSun<.42;
      const studyOnly=isFreeCosmic&&freeStopKey==='study';
      const discovering=isFreeCosmic&&freeStopKey==='discover';
      const viewingNebula=focusNebula&&Math.hypot(focusNebula.x-curCamX,focusNebula.y-curCamY,focusNebula.z-curCamZ)<focusNebula.widthUnits*6;
      const proj = (!isFreeCosmic || (!viewingNebula&&dToSun<3.8&&!realGalaxiesVisible))
        ? cosmic.projectHighlights(camera, cw, ch, curCamX, curCamY, curCamZ, isFreeCosmic&&dToSun>1.02&&mapFilter==='all')
        : [];
      const sunP = (!isFreeCosmic || (!viewingNebula&&!studyOnly&&camR < 3.8&&!realGalaxiesVisible))
        ? cosmic.projectSun(camera, cw, ch, curCamX, curCamY, curCamZ)
        : null;
      // Where a star can be chosen, those with a spoken story turn gold. Other subjects of the free flight keep the picture to themselves.
      const told = cosmic.storyStars.choose(sightline || chart.current || viewingNebula ? NO_STARS : proj, performance.now() / 1000);
      let ctxP = [];
      if (isFreeCosmic) {
        if (locatedStar&&!realGalaxiesVisible){
          const {x,y,z,caseObj}=locatedStar;
          starScreen.set(x,y,z).project(camera);
          if(starScreen.z>=-1&&starScreen.z<=1){
            starMarker.x=(starScreen.x+1)*cw*.5;starMarker.y=(1-starScreen.y)*ch*.5;
            starMarker.id=caseObj.id;starMarker.caseObj=caseObj;
            ctxP.push(starMarker);
          }
        }
        if (camR < 120 && !realGalaxiesVisible && !studyOnly) {
          const raw=cosmic.projectContext(camera,cw,ch,curCamX,curCamY,curCamZ,{includeGalaxies:discovering||camR>2.65,explore:true});
          for(const p of raw){
            if(!p.visible)continue;
            const lm=p.lm;
            if(viewingNebula&&lm.id!==focusNebula.id)continue;
            if(lm.id===focusNebula?.id||lm.id===focusNeighbour?.id){
              ctxP.push({...p,focus:true});
            }else if(lm.kind==='galaxy'){
              if((camR<12&&p.depth<12)||(camR>=12&&p.depth<90&&p.id.startsWith('M')))ctxP.push(p);
            } else if(lm.kind==='dwarf'){
              const reach=lm.light>.28?9:lm.radius*105;
              if(p.depth<reach && (camR>2.65||Math.hypot(lm.x-curCamX,lm.y-curCamY,lm.z-curCamZ)<lm.radius*8))ctxP.push(p);
            } else if (p.id==='SGR_A' ? camR<3.8 : nearSun&&p.depth<.55)ctxP.push(p);
          }
        }
        // The card speaks of a marker, so that marker stays while the card is open.
        const stop=hud.solarCardKey;
        const giant=!!stop?.startsWith('GIANT_POS_');
        const nearGiants=nearSun&&!realGalaxiesVisible&&!studyOnly&&!viewingNebula;
        if(nearGiants||giant){
          for(const p of cosmic.projectGiantLandmarks(camera,cw,ch,curCamX,curCamY,curCamZ,{maxDomain:'mw',stop})){
            if(p.id===stop)ctxP.push({...p,focus:true});
            else if(nearGiants)ctxP.push(p);
          }
        }
        if(camR>=3.8&&!realGalaxiesVisible){
          const padding=ch<480?86:108,home=cosmic.projectHome(camera,cw,ch,curCamX,curCamY,curCamZ,padding);
          if(home)ctxP.push(home);
          const oldest=cosmic.projectOldestLight(camera,cw,ch,padding);
          if(oldest)ctxP.push(oldest);
        }
        const inWeb=camR>=45&&camR<605;
        if(inWeb||stop?.startsWith('CL_')){
          const clusters=cosmic.projectCosmicLandmarks(camera,cw,ch,curCamX,curCamY,curCamZ,stop);
          for(const p of clusters){
            if(p.id===stop){ctxP.push({...p,focus:true});continue;}
            if(!inWeb)continue;
            if(p.id==='CL_LOCAL_GRP' && (realGalaxiesVisible||camR<72))continue;
            if(camR<66&&p.depth>75)continue;
            if(realGalaxiesVisible&&!SURVEY_PINS.has(p.id))continue;
            ctxP.push(p);
          }
        }
      }
      hud.updatePins(proj, sunP, { visible: true, activeId: activeCaseObj?.id, mode, contextPins: ctxP,
        mapDist: camR,nearSun,studyOnly,discovering,told });
    } else {
      cosmic.storyStars.choose(NO_STARS, performance.now() / 1000);
      hud.updatePins([], null, { visible: false });
    }
    if (earthPinsFade > 0.02 && activeSceneKey === 'earthGaia' && earthGaia?.projectEuropePins) {
      const ePins = earthGaia.projectEuropePins(camera, cw, ch);
      hud.updateEarthPins?.(ePins, earthPinsFade, { hasCard: tributeCardActive });
    } else {
      hud.updateEarthPins?.([], 0);
    }

    if (visitRequest && !awaitsVisit(visitRequest)) showVisit(null);
    const cardKey = mode === 'free' && hud.solarCardKey;
    if (cardKey && freeDomain !== 'cosmic') hud.updateSolarImage?.(cardKey, pictureState(cardKey));
    if (mode === 'free' && freeDomain === 'solar' && activeSceneKey === 'solar' && solar?.projectLabels) {
      const key=!freeGlide?solarFocus?.key:null;
      if(key!==moonLightKey||key&&simTime>=moonLightDue){
        moonLightKey=key;
        moonLightDue=simTime+.25;
        hud.updateMoonLight?.(key,key?solar.getMoonLight?.(key):null);
      }
      hud.updateSolarPins?.(solar.projectLabels(camera, cw, ch, { showAllMissions: !!hud.showAllMissions, focusKey: solarFocus?.key || freeGlide?.focusOnArrive || null }), { visible: true });
      hud.updateGiantsRuler?.(null);
    } else if ((mode === 'case' || (mode === 'film' && caseFromFilm)) && (activeCaseObj?.isAlphaCen || activeCaseObj?.isScaleGiants || activeCaseObj?.id === 'SGR_A') && hypotheses?.projectLabels) {
      hud.updateSolarPins?.(hypotheses.projectLabels(camera, cw, ch), { visible: true, force: true });
      hud.updateGiantsRuler?.(activeCaseObj?.isScaleGiants ? (hypotheses.getRulerState?.(camera, cw, ch) || null) : null);
    } else {
      hud.updateSolarPins?.([], { visible: false });
      hud.updateGiantsRuler?.(null);
    }
    hud.updateNebulaNote?.(cosmic.nebulaMissing);
    // A line that names the Planck map holds only while there is one.
    const sourced = label => cosmic.planckNote && (label?.planck || label?.note?.includes('Planck'))
      ? { ...label, note: cosmic.planckNote } : label?.planck ? { ...label, changed: label.changed + label.planck } : label;
    hud.syncCentreView?.(mode === 'case' && !caseFromFilm && activeCaseObj?.id === 'SGR_A' ? hypotheses?.getStageClock?.() : null);
    let exploreLabel = null;
    if (mode === 'film' && docEdition !== 'story' && time < 26.5) {
      const d = Math.hypot(curCamX, curCamY, curCamZ);
      const label = opening?.focus==='virgo' ? {scale:'VIRGO CLUSTER',note:'Approaching M87 · galaxy light reconstructed from observations'}
        : opening?.focus==='transition' ? {scale:'TOWARDS HOME',note:'From the compressed survey to the Local Group'}
        : opening?.focus==='group' ? {scale:'LOCAL GROUP',note:'Andromeda and our Milky Way'}
        : opening?.focus==='home' ? {scale:'MILKY WAY',note:'Coming home to our galaxy'}
        : imaginedHorizon ? { scale: 'BEYOND OUR HORIZON', note: 'One imagined continuation · beyond observation' }
        : d > 560 ? { scale: 'OBSERVABLE UNIVERSE', note: 'ESA/Planck Collaboration · last scattering in false colour' }
        : d > 280 ? { scale: 'EARLY UNIVERSE & CMB', note: 'Entering the galaxy surveys · compressed distances' }
        : d > 110 ? { scale: 'COSMIC WEB', note: 'Galaxy surveys · distances compressed · incomplete sky' }
        : d > 58 ? { scale: 'VIRGO & LANIAKEA', note: 'Virgo · galaxy and cluster surveys · compressed map' }
        : d > 10 ? { scale: 'LOCAL GROUP', note: 'Andromeda (M31), Triangulum (M33) & Milky Way · ~2.5 Mly' }
        : d > 3.2 ? { scale: 'MAGELLANIC NEIGHBOURS', note: 'Large (~163 kly) & Small (~200 kly) Magellanic Clouds · Milky Way satellites' }
        : d > 1.2 ? { scale: 'MILKY WAY', note: 'Our warped spiral galaxy · ~100 kly across' }
        : { scale: 'ORION SPUR', note: 'Approaching our Solar System · 26.5 kly from centre' };
      hud.setScaleRibbon?.(sourced(label));
    } else if (mode === 'film' && lastSolarJourney && usesSolar(time)) {
      const label = journeyLabel(lastSolarJourney, lastSolarU);
      const part = label && solar?.missingPart(label.scale.replace('THE ', '').toLowerCase());
      hud.setScaleRibbon?.(part ? { ...label, note: 'Illustration, its map could not be loaded' } : label);
    } else if(mode==='free'&&freeDomain==='cosmic'&&scaleInfo){
      const selected=(chart.current||chartAim.model)?.record;
      const drawn=selected&&surveyClass(chart.shows(selected,camera,ch));
      if(drawn)starLabel=drawn.short;
      const label=course?.target.passed&&!freeGlide?{
        id:'passed',scale:'Cosmic Web',note:'Your galaxy is behind you. Previous view takes you back.',changed:mapLimits(scaleInfo)
      }:selected&&!freeGlide?{
        id:selected.id,scale:surveyName(selected),
        note:drawn.note,changed:mapLimits(scaleInfo)
      }:viewCaption(freeStopKey,scaleInfo,realGalaxiesVisible,cosmic.realGalaxiesInfo,!!freeGlide,sightline);
      exploreLabel=sourced(label);
      hud.setScaleRibbon?.(exploreLabel,{visible:false});
    } else if(mode==='free'&&freeDomain==='solar'){
      exploreLabel={id:'solar',scale:'Solar System',note:'The Sun and everything that circles it.',changed:'The distances between the planets are squeezed. Planets and moons are drawn larger than they are.'};
      hud.setScaleRibbon?.(exploreLabel,{visible:false});
    } else {
      hud.setScaleRibbon?.(null);
    }
    if(mode!=='free'&&chart.current){chart.clear();trail.length=0}
    const freeSky=mode==='free'&&freeDomain==='cosmic'&&activeSceneKey==='cosmic';
    const chooseHere=freeSky&&chart.available&&(realGalaxiesVisible||scaleInfo?.compressed&&!scaleInfo?.blend);
    if(course&&!freeSky)releaseCourse();
    webFlightOn=chooseHere&&!realGalaxiesVisible&&!course?.target.local;
    chartAim.update(webFlightOn&&(!scaleInfo.beyond||course?.target.approaching)&&(!freeGlide||freeGlide.rotationOnly&&chartAim.model),
      camera,cw,ch,simTime,movingCloser||keys.f&&!keys.b,refreshApproach);
    movingCloser=false;
    chartUI.update(freeSky,chooseHere,freeGlide,trail.length>0,camera,cw,ch,cosmic.realGalaxiesInfo.desi,webFlightOn);
    if (mode !== 'film') {
      const title = exploreLabel?.scale || (
        mode === 'free' && freeDomain === 'cosmic'
          ? (focusNeighbour ? focusNeighbour.name : focusNebula ? (focusNebula.publicId || focusNebula.shortId) : freeStopKey === 'sun_gal' ? 'Solar neighbourhood' : 'Milky Way')
          : mode === 'free' && activeSceneKey === 'earthGaia' ? 'Earth and Gaia'
          : activeCaseObj?.shortName || activeCaseObj?.publicId || 'Selected star'
      );
      const summary = exploreLabel?.note || (
        mode === 'free' && freeDomain === 'cosmic'
          ? (focusNeighbour ? 'A neighbour of the Milky Way.'
            : focusNebula ? cosmic.nebulaReady?.(focusNebula.id) ? 'A cloud among the stars, photographed by a telescope.' : cosmic.nebulaMissing?.(focusNebula.id) ? 'Its photograph has not arrived, so its place is empty.' : 'Its photograph is on its way.'
            : freeStopKey === 'sun_gal' ? 'The stars around the Sun.'
            : 'The galaxy that is home to the Sun.')
          : mode === 'free' && activeSceneKey === 'earthGaia' ? 'Earth, and the spacecraft that measured the stars.'
          : 'See what was measured here, and what is only a model.'
      );
      const canReadMore = mode === 'free' && (chartUI.hasSelected || !!hud.hasScaleReading?.());
      const hasPhotos = mode === 'free' && freeDomain === 'cosmic' && chartUI.photographs;
      const changed = exploreLabel?.changed || (
        mode !== 'free' ? ''
          : activeSceneKey === 'earthGaia' ? 'The Moon is about 384,000 kilometres from Earth, and Gaia worked 1.5 million kilometres away. Here both stand much closer, and Gaia is drawn far larger.'
          : focusNebula && cosmic.nebulaReady?.(focusNebula.id) ? 'The photograph is flat, while the cloud has depth. Telescopes also record light that eyes cannot see, and its colours are chosen.'
          : ''
      );
      proof.setView({ title, summary, changed, canReadMore, hasPhotos });
    }
    if (freeSky && !realGalaxiesVisible && !freeGlide && hud.exploreLabels && freePos.length() >= 3.8 &&
        cosmic.projectMilkyWayBeacon) {
      const padBottom = ch<480?86:108;
      const beacon = cosmic.projectMilkyWayBeacon(camera, cw, ch, curCamX, curCamY, curCamZ, padBottom);
      beacon.distText=scaleInfo?.compressed||scaleInfo?.blend?scaleInfo.text:localText(beacon.distUnits||0);
      hud.updateMwBeacon?.(beacon.onScreen&&!chart.current ? null : beacon);
    } else {
      hud.updateMwBeacon?.(null);
    }
    // Only the destination can teach a new control. Never consume a tip in
    // mid flight, during loading or on a scale crossed along the way.
    if (mode === 'free') {
      const lesson = freeGlide || chart.waiting || transitionVeil > .15 || activeSceneKey !== freeDomain
        ? null : flightLesson(freeStopKey, freeDomain, solarFocus, chart.current || chartAim.model, realGalaxiesVisible, chooseHere);
      if (lesson !== lastFlightLesson) {
        lastFlightLesson = lesson;
        hud.showFlightLesson?.(lesson);
      }
    }
    hud.setWarpLegendVisible?.(warpLegendVisible);

    hud.setWarpVeil(veil, veilTint);
    // While another place loads, the story waits. Whoever stays at the star still hears it.
    if (starFirst >= 0 && mode === 'case' && !visitRequest && veil < .1 && !enteringStar && !bootWarming) {
      starFirst += Math.min(.25, dt);
      if (starFirst >= STAR_FIRST_SEC) endStarFirst(true);
    }
    hud.updateTelemetry({ hidden: mode === 'film' && docEdition === 'story', hideSpeed, speedKmS: (mode === 'film' && isPaused) ? 0 : speedKmS, distKm, distLabel, starLabel, snap: mode === 'film' && isPaused });
    lastSpeedKmS = speedKmS;
    const speedNorm = clamp(Math.log10(1 + speedKmS) / 18, 0, 1);
    const nextCue = mode === 'film' ? findNextCue(time, currentCue) : null;
    const inStarPreview = mode === 'film' && caseFromFilm && !!activeCaseObj;
    cadenceKey = `${mode}|${activeSceneKey}|${mode === 'film' ? (currentCue?.id ?? '') : ''}`;
    if (bootWarming && leftStart()) endBoot();
    const mixFrame={
      edition:docEdition,
      tail:Math.max(0,finalePullSec),
      actIndex,
      speedNorm,
      paused: isPaused && mode === 'film',
      cue: mode === 'film' ? currentCue : null,
      nextCue,
      time,
      rate,
      mode,
      caseObj: (mode === 'case' || inStarPreview) ? activeCaseObj : null,
      caseFlux,
      caseFluxRange: activeCaseFluxRange,
      caseScrubbing,
      caseFromFilm: inStarPreview,
      flightMotion,flightScale,flightTurn,observedFlux,
      rehearsal:!!(bootWarming||hud.isRehearsing),
      sonifying:!!hud.isSonifying
    };
    audio.update(mixFrame);
    if(arrival&&!mixFrame.rehearsal)audio.arrive?.(arrival,1);

    // Stash per-frame lights for before-render pass
    frameLights = lights;
    if (freeGlide || enteringStar || hop) unsettle(); // The arrival still links and uploads
    if (!hop && !freeGlide?.hop && !enteringStar && document.body.classList.contains('hopping')) {
      document.body.classList.remove('hopping');
      // The button was gone for the time of the flight. Whoever goes on with the keyboard finds it again.
      if (hopFocus && mode === 'case' && document.activeElement === document.body) hopFocus.focus({ preventScroll: true });
      hopFocus = null;
    }
    hud.storyFlight?.(!!(freeGlide || enteringStar || hop), sec);
    // At time zero the opening view is static. Stage still redraws on resize,
    // context restoration and explicit requests. Paused scenes later in the film
    // retain their motion, including clouds, star fields and instrument sweeps.
    const gate=atStartGate();
    // The same holds for the star orbits around Sagittarius A* with reduced motion and a stopped clock.
    const centreStill=mode==='case'&&activeSceneKey==='hypotheses'&&activeCaseObj?.id==='SGR_A'&&
      hypotheses.isStageStill()&&!caseSubText&&!audio.isVoiceSpeaking('case');
    const steering=!!(keys.f||keys.b||keys.l||keys.r||keys.u||keys.d)||dragging||freeVel.lengthSq()>0;
    if(steering)pacing.touch();
    if(casePlayedFrom!==pacing.acted){casePlayedFrom=pacing.acted;casePlayed=0;}
    inMotion=steering||!!freeGlide||!!hop;
    swift=flightCheck.even&&(mode==='film'?!isPaused&&inParts(storyFilm.swift,time):!!freeGlide||!!hop||enteringStar||!!landing||!!leaving);
    calmLevel=gate||bootWarming||hud.isRehearsing?'full':pacing.read({
      saving,playing:mode==='film'&&!isPaused,gentle:inParts(storyFilm.gentle,time),swift,
      busy:!!freeGlide||enteringStar||!!landing||starArrival>=0||!!leaving||dawn>=0||starFirst>=0||filmPrepBusy||veil>.001||proof.recede.moving||
        !!(activeSceneKey==='cosmic'&&(cosmic.pendingVisuals||cosmic.storyStars.fading||guidesFading||hud.namesComing)),
      // A light curve runs through once before the view may stand still, and a voice may still be loading.
      alive:audio.isVoiceSpeaking(mode==='film'?'film':'case')||audio.voicePending('case')||audio.isVoiceSpeaking('guide')||audio.voicePending('guide')||!!caseSubText||!!hud.isSonifying||caseScrubbing||
        // "Play all" counts the pictures until it gives up on a voice that does not come.
        mode==='case'&&!!hud.playingStories||
        mode==='case'&&casePhasePlaying&&casePlayed<1&&!activeCaseObj?.isContext
    });
    flow=calmLevel==='still'?Math.max(0,flow-sec/1.4):1;
    const resting=rest.update((flow===0||centreStill||mode==='free'&&freeDomain==='cosmic'&&activeSceneKey==='cosmic')&&
      !freeGlide&&!enteringStar&&!landing&&starArrival<0&&!leaving&&dawn<0&&starFirst<0&&!dragging&&!bootWarming&&!hud.isRehearsing&&!filmPrepBusy&&
      !(activeSceneKey==='cosmic'&&(cosmic.pendingVisuals||cosmic.storyStars.fading||guidesFading||hud.namesComing))&&veil<=.001&&reenterCooldown<=0&&freeVel.lengthSq()===0&&
      !(keys.f||keys.b||keys.l||keys.r||keys.u||keys.d),mixFrame,centreStill?undefined:exploreViewKey);
    // The Milky Way at rest still gains samples for a fixed number of frames. Stop once it has them. No
    // other scene draws it, so there it would never finish.
    const quiet=resting&&!(activeSceneKey==='cosmic'&&cosmic.galaxyRefining);
    // The Magellanic Clouds take fewer steps while the view moves. The last picture waits until they have all of
    // them again. Another scene has a camera of its own.
    const sharp=activeSceneKey!=='cosmic'||cosmic.sharpenNeighbours(camera);
    // Nor is a view at rest while its parts step back for "How do we know?".
    stage.continuous=!gate&&!(quiet&&sharp&&!proof.recede.moving);
    still.update(!gate&&!stage.continuous);
    updateGate(gate);
    proof.sync(veil);
  }

  let frameLights = null;
  const emptyLights = [];
  // "How do we know?" belongs to Explore. A star page has its own words beside it, and in the film the captions hold its place.
  // While "Judge for yourself" waits for the last answer, its words would name the cause.
  const proof = stage.own(createProofMode({
    app: document.getElementById('app'), stage, camera, glare, reduced: () => reduced, onTap: () => audio.playSfx?.('filter'),
    starSets: { choose: chooseStars, fromSun: lookFromSun },
    onReadMore: button => chartUI.openSelected(button) || hud.openScaleReading?.(button),
    view: veil => bootWarming || hud.isRehearsing || hud.flightPractice || caseBare || mode !== 'free' ? null : {
      key: [mode, activeSceneKey, freeStopKey, activeCaseObj?.id, hypotheses?.getStageFocus?.(), activeCaseModelOverride, mapFilter, realGalaxiesVisible, getGlobalStarFilter(), solar?.venusView, solar?.jupiterView,
        cosmic.starSets.shown, rings, discWarp, getShownProximaView(), proximaClimateState(getShownProximaView())].join('|'),
      away: !!freeGlide || enteringStar || !!landing || !!leaving || dawn >= 0 || veil > .001 }
  }));
  starSetsListeners.push(state => proof.setStarSets(state));
  tellStarSets();
  // Cadence governor, level 2 of the smoothness governor (level 1 is the galaxy volume governor in
  // scene-cosmic.js). When the GPU cannot hold 60 fps even with the lighter galaxy target (Firefox on an
  // R9 200 class GPU during the galaxy flights: 25-40 fps), film frames alternate irregularly between
  // 17, 33, 50 and 67 ms. A steady 30 fps cadence (two refreshes per frame) looks much smoother than
  // that judder, so the film switches to it while the overload lasts. It returns to 60 fps when the
  // GPU timer shows headroom or, without a timer, at the next scene or mode change, or at a narration
  // cue change once the lock has been held for holdMs. Interactive modes always stay at display rate.
  const cadence = {
    locked: false, disabled: false, locks: 0, clock: 0, lockedAt: 0, releasedAt: -1, holdMs: 20000, key: '',
    winT: 0, winN: 0, winSlow: 0, winGpu: 0, winGpuN: 0, over: 0, calm: 0, wasAdaptive: false, keepScale: 1,
    calmView: false, paced: false, saves: false, budgetMs: 0
  };
  let cadenceKey = '';
  const sceneOfKey = (k) => k.slice(0, k.lastIndexOf('|'));
  // Both an overload and a calm view ask for 30 pictures a second.
  function setPace() {
    const p = stage.pacer, on = cadence.locked || cadence.calmView, saves = on && saving && !cadence.locked;
    if (!p || cadence.paced === on && cadence.saves === saves) return;
    if (cadence.paced) {
      if (cadence.budgetMs) stage.budget.ms = cadence.budgetMs;
      if (cadence.wasAdaptive && !stage.adaptive && !stage.disposed) stage.quality(cadence.keepScale, true);
    }
    cadence.paced = on;
    cadence.saves = saves;
    if (on) {
      // The resolution budget targets 30 fps: a deliberate 30 fps cadence must not read as a miss. Whoever saves energy
      // sees this cadence all the time, so there the budget goes on and only answers below 24.
      cadence.wasAdaptive = stage.adaptive;
      cadence.keepScale = flightDetail.full ?? stage.budget?.scale ?? 1;
      cadence.budgetMs = stage.budget?.ms ?? 0;
      if (saves && stage.budget) stage.budget.ms = 1000 / 24;
      else stage.adaptive = false;
    }
    p.fps = on ? 30 : 0;
    p.divisor = on;
    p.resync();
  }
  function setCadenceLock(on) {
    if (!stage.pacer || cadence.locked === on) return;
    cadence.locked = on;
    if (on) {
      cadence.locks++;
      cadence.lockedAt = cadence.clock;
      cadence.key = cadenceKey;
    } else cadence.releasedAt = cadence.clock;
    setPace();
    cadence.winT = cadence.winN = cadence.winSlow = cadence.winGpu = cadence.winGpuN = cadence.over = cadence.calm = 0;
  }
  function governCadence(frameMs, gpuMs) {
    const c = cadence;
    if (c.disabled || mode !== 'film' || bootWarming || document.hidden) {
      if (c.locked) setCadenceLock(false);
      return;
    }
    if (!(frameMs > 0) || frameMs > 120) return;
    c.clock += frameMs;
    // The slow frames of a calm part are asked for and say nothing about the load.
    if (c.calmView && !c.locked) { c.winT = c.winN = c.winSlow = c.winGpu = c.winGpuN = c.over = 0; return; }
    if (c.locked && cadenceKey !== c.key) {
      if (sceneOfKey(cadenceKey) !== sceneOfKey(c.key) || c.clock - c.lockedAt >= c.holdMs) {
        setCadenceLock(false);
        return;
      }
      c.key = cadenceKey;
    }
    c.winT += frameMs;
    c.winN++;
    if (frameMs > 22) c.winSlow++;
    if (gpuMs > 0) { c.winGpu += gpuMs; c.winGpuN++; }
    if (c.winT < 1000) return;
    const slow = c.winSlow / c.winN;
    const gpu = c.winGpuN * 2 >= c.winN ? c.winGpu / c.winGpuN : 0;
    c.winT = c.winN = c.winSlow = c.winGpu = c.winGpuN = 0;
    if (c.locked) {
      if (gpu > 0) {
        c.calm = gpu < 12.5 ? c.calm + 1 : 0;
        if (c.calm >= 3) setCadenceLock(false);
      }
      return;
    }
    // Level 1 goes first: while the galaxy target can still shrink, the cadence stays at 60 fps.
    const gg = cosmic.galaxyGovernor;
    const galaxyHasRoom = activeSceneKey === 'cosmic' && !!gg?.active && gg.factor > gg.min + 0.001;
    const over = gpu > 0 ? gpu > 16.2 : slow >= 0.2;
    c.over = over && !galaxyHasRoom ? c.over + 1 : 0;
    if (c.over >= 2) {
      // A release that ran straight back into the overload holds the next lock longer.
      if (c.releasedAt >= 0 && c.clock - c.releasedAt < 4500) c.holdMs = Math.min(c.holdMs * 2, 80000);
      setCadenceLock(true);
    }
  }
  const gpuSamples = createGpuSampleCursor(stage.stats);
  let lastUseAt = 0;
  stage.use((_, dt) => {
    const slow = calmLevel !== 'full';
    if (slow !== cadence.calmView) { cadence.calmView = slow; setPace(); }
    const nowMs = performance.now();
    const frameMs = lastUseAt > 0 ? nowMs - lastUseAt : 0;
    const steer = !bootWarming && storyRehearsal === null && !document.hidden && !stage.paused && !stage.holds &&
      !stage.probing && !stage.inCut && !stage.lastFrameCut;
    lastUseAt = stage.continuous && steer ? nowMs : 0;
    // Frames that reuse the galaxy march (a paused film, a still view) are cheaper than the playback they
    // would stand for, so the cadence governor skips the readings that may describe them.
    const galaxyStale = activeSceneKey === 'cosmic' && cosmic.galaxyReadingsStale;
    const gpuMs = gpuSamples.read(steer && !galaxyStale && frameMs > 0 && frameMs <= 120);
    governCadence(steer && !galaxyStale ? frameMs : 0, gpuMs);
    if (saving && cadence.locked) flightCheck.fail();
    flightCheck.read(saving && swift && !cadence.paced, steer ? frameMs : 0);
    if (activeSceneKey === 'cosmic') {
      // A locked 30 fps cadence says nothing about 60 fps headroom: level 1 holds its factor meanwhile.
      // While the stage resolution budget is below its maximum it reads every frame time, and reused galaxy
      // frames would read as room to grow: the galaxy is then marched every frame.
      const budget = stage.budget;
      cosmic.before(simTime, { renderer, camera, dimensions, frameMs: steer && !cadence.paced ? frameMs : 0, gpuMs,
        reuse: !(stage.adaptive && budget && budget.scale < Math.min(budget.max, flightDetail.lines)),settled:rest.fine||savingPicture });
    }
    else if (activeSceneKey === 'solar' && solar) solar.before?.(mode === 'free' ? 0.45 : lastSolarU, simTime, {
      camera, dimensions, journey: mode === 'free' ? null : lastSolarJourney, outwardU: lastSolarU
    });
    else if (activeSceneKey === 'earthGaia' && earthGaia) earthGaia.before?.(mode === 'free' ? 0.68 : clamp((time - 44) / 26, 0, 1), simTime, { camera, dimensions });
    glare.update(camera, frameLights || emptyLights, dt);
    proof.before(dt);
    lens.final = glare.count ? withGlare : withoutGlare;
  });

  // Boot initial frame (preload Planck 2018 CMB & 8K Milky Way cubemap so zero mid-flight upload spike hits!)
  hud.setProgress(78, 'Preparing opening scene...');
  await Promise.all([
    within(Promise.resolve(cosmic.preloadCmb?.()).then(uploadViaBitmap).catch(() => false), ARRIVAL_LIMIT),
    Promise.race([skyReady, new Promise(r => setTimeout(r, 1400))]),
    docEdition === 'story' ? storyPlace(time) : usesSolar(time) ? ensureSolar() : Promise.resolve(),
    docEdition !== 'story' && time >= 44 && time < 70 ? ensureEarthGaia() : Promise.resolve(),
    docEdition !== 'story' && time >= 194 && time < 242 ? ensureHypotheses() : Promise.resolve()
  ]);
  stage.start(run);
  // Build the shared 3D star convection volume once on the loading screen, so Act 1 never pauses for it (~80 ms).
  await calm();
  try {
    const sharedStars = getSharedStarResources(lean);
    if (sharedStars?.field) renderer.initTexture(sharedStars.field);
    stage.own({ dispose() { sharedStars?.release?.(); } });
  } catch { /* ignore */ }
  // Pre-upload 8K cubemap & pre-allocate warped galaxy offscreen target on the loading screen (not at ft = 21.5!)
  await calm();
  warmSkyCubemap();
  // The 10 deep-sky nebula images (~260 KB) used to load and upload as <img> in one frame at
  // ft ~19 s (~40 ms at 1080p). Fetch them now and upload one every ~2 frames via ImageBitmap.
  try { cosmic.prefetchNebulae?.(uploadViaBitmap); } catch { /* ignore */ }
  await calm();
  try {
    cosmic.update({ camX: 0, camY: 2, camZ: 2, time: 0, camera, dimensions, deepFieldGain: 0, galaxyOp: 0.02, localGroupOp: 0, nebulaeOp: 0 });
    cosmic.before(0, { renderer, camera, dimensions });
  } catch { /* ignore */ }
  // Behind the start screen the scenes of the film begin here. Their downloads and links overlap with the
  // last steps of the opening scene and with the interface rehearsal, which mostly waits for drawn frames.
  if (prepare) { void prepareFilm(); stage.request(); }
  // Precompile ALL cosmic layers (including hidden CMB, cluster swarms, HEALPix dome, warp) before hiding loader
  if (renderer?.compileAsync) {
    await calm();
    try { await compileChunkForcedVisible(cosmic.scene, cosmic.scene, passTarget(stage)); } catch { /* ignore */ }
  }
  await calm();
  await drawRehearsalSliced(cosmic.scene, cosmic.scene);
  await interfaceReady;
  // Links in the background where the browser can. The start does not wait for it. A restored context asks again.
  warmStill = () => { for (const final of [withGlare, withoutGlare]) void still.prepare(final); };
  warmStill();
  await nextFrame();
  await nextFrame();
  hud.setProgress(100, 'Ready');
  await nextFrame();
  hud.hideLoader();
  opened = performance.now();

  // Pointer, 2-finger pinch-to-zoom & wheel interaction helpers
  const activePointers = new Map();
  let pinchDist = 0,pinchX=0,pinchY=0;
  const getPinchDist = () => {
    const it = [...activePointers.values()];
    return it.length >= 2 ? Math.hypot(it[0].x - it[1].x, it[0].y - it[1].y) : 0;
  };
  function forgetPointer(){
    skyX=skyY=NaN;overStar=false;
  }
  canvas.addEventListener('pointerleave',forgetPointer);
  canvas.addEventListener('pointerdown', ev => {
    forgetPointer();
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    // Whoever clicks on the way to the next star is there at once.
    if (hop) { const { cs, model } = hop; hop = null; void openCaseDirect(cs, { initialModel: model }); return; }
    if (freeGlide?.hop) { freeGlide.elapsed = freeGlide.duration; rest.wake(); return; }
    activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    try { canvas.setPointerCapture(ev.pointerId); } catch {}
    if (activePointers.size >= 2) {
      dragging = false;
      dragDist = 999; // suppress tap-pick on pinch release
      const [a,b]=activePointers.values();
      pinchX=(a.x+b.x)*.5;pinchY=(a.y+b.y)*.5;
      pinchDist = getPinchDist();
      return;
    }
    dragging = true; dragDist = ev.isPrimary===false?999:0; lastX = ev.clientX; lastY = ev.clientY;
  });
  const endPointer = (ev, allowTap) => {
    const last=activePointers.get(ev.pointerId);
    if(!last)return;
    dragDist+=Math.hypot(ev.clientX-last.x,ev.clientY-last.y);
    activePointers.delete(ev.pointerId);
    if (activePointers.size >= 2) {
      pinchDist = getPinchDist();
      return;
    }
    pinchDist = 0;
    if (activePointers.size === 1) {
      const rem = activePointers.values().next().value;
      lastX = rem.x; lastY = rem.y;
      dragging = true; dragDist = 999;
      return;
    }
    const wasDragging = dragging;
    dragging = false;
    if (allowTap && wasDragging && dragDist < 6 && !hud.flightPractice) {
      if (mode === 'free' && freeDomain === 'cosmic') {
        const star=!realGalaxiesVisible&&hud.exploreLabels&&!freeGlide&&!chart.current&&
          hud.pointAtStar?.(ev.clientX,ev.clientY,true);
        if(!star&&!freeGlide)chartUI.hover(ev.clientX,ev.clientY,camera,true,ev.pointerType==='touch',ev.shiftKey);
        // A mouse still rests here. The next key asks at this place, as it does after a move.
        if(ev.pointerType!=='touch'){skyX=ev.clientX;skyY=ev.clientY}
      } else if (mode === 'free' && freeDomain === 'solar' && activeSceneKey === 'solar' && solar?.pickBody) {
        const rect = canvas.getBoundingClientRect();
        const hit = solar.pickBody(ev.clientX - rect.left, ev.clientY - rect.top, camera, rect.width, rect.height);
        if (hit) {
          hud.markMissionVisited?.(hit.key);
          void goFreeStop(hit.key);
        }
      } else if (mode === 'case' && activeCaseObj?.isAlphaCen && hypotheses?.pickStageBody) {
        const rect = canvas.getBoundingClientRect();
        const picked = hypotheses.pickStageBody(ev.clientX - rect.left, ev.clientY - rect.top, camera, rect.width, rect.height);
        if (picked) focusStage(picked);
      }
    }
  };
  canvas.addEventListener('pointercancel', ev => endPointer(ev, false));
  const dropPinFlight=bindLocalGalaxyPins(document.getElementById('explorePins'),{
    wheel:(ev,id)=>!!(id||course)&&courseWheel(ev,id),
    pointerenter:(ev,id)=>{pinHover=id;skyX=ev.clientX;skyY=ev.clientY},
    pointerleave:()=>{pinHover='';forgetPointer()},
    pinch:coursePinch,cancelTouch:ev=>endPointer(ev,false)
  });
  canvas.addEventListener('pointermove', ev => {
    if (activePointers.has(ev.pointerId)) {
      activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    }
    if (activePointers.size >= 2) {
      const curD = getPinchDist();
      if (pinchDist > 8 && curD > 8) {
        const rawRatio=pinchDist/curD;
        const ratio = clamp(rawRatio, 0.72, 1.38);
        pinchDist = curD;
        if (mode === 'case' || (mode === 'film' && caseFromFilm)) {
          const maxZ = (mode === 'case' && !caseFromFilm) ? 3.6 * caseReach() : 2.4;
          if(mode==='case')lastWheelDir=Math.sign(ratio-1)||lastWheelDir;
          zoomCase(Math.pow(ratio, 1.25), maxZ);
        } else if (mode === 'free') {
          const lesson = hud.flightPractice;
          if (lesson ? !lesson.acceptsPinch(rawRatio) : coursePinch(rawRatio,pinchX,pinchY)) return;
          if (freeDomain === 'solar' && solarFocus && !freeGlide) {
            solarFocus.tDist = clamp(solarFocus.tDist * Math.pow(ratio, 1.25), solarFocus.minDist, solarFocus.maxDist);
          } else {
            if(freeGlide?.handover||chart.waiting)stopHere();
            cancelPassage();
            releaseDiscoveryView();
            freeGlide = null;
            const h=focusNebula||locatedStar||focusNeighbour;
            const target=chart.current||(freeDomain==='cosmic'&&!realGalaxiesVisible&&chartAim.current?.centred&&chartAim.current);
            const reach=target?chartReach(target):h?Math.max(focusNebula?.widthUnits*.36||.0004,
              Math.hypot(freePos.x-h.x,freePos.y-h.y,freePos.z-h.z)):Math.max(.044,freePos.length());
            const step=target
              ? approachStep(target,reach,2.8*Math.log(ratio))
              : reach*.81*(1-ratio);
            _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
            freePos.addScaledVector(_fwd, step);
            lesson?.travel(step / reach);
            if(target){
              movingCloser=step>0;
              freeVel.setScalar(0);freeBaseSmooth=-1;
            }
          }
        }
      } else {
        pinchDist = curD;
      }
      return;
    }
    if (dragging) {
      const dx = ev.clientX - lastX, dy = ev.clientY - lastY;
      lastX = ev.clientX; lastY = ev.clientY;
      dragDist += Math.hypot(dx, dy);
      if (mode === 'case' || (mode === 'film' && caseFromFilm)) {
        const pace = turnPace();
        caseOrbit.tYaw -= dx * 0.0055 * pace;
        caseOrbit.tPitch = clamp(caseOrbit.tPitch + dy * 0.0045 * pace, -1.1, 1.1);
        caseOrbit.look += dy * 0.0045;
        if (dragDist > 3) {
          orbitHintTimer = 1.25;
          if (caseAutoTrack) { caseAutoTrack = false; hud.setPhaseTrackState?.(false); }
        }
      } else if (mode === 'free') {
        const lesson = hud.flightPractice;
        if (lesson && !lesson.turning) return;
        if (freeGlide) {
          if (dragDist < 4) return;
          const arriveKey = freeGlide.focusOnArrive || null;
          const prog = freeGlide.elapsed / Math.max(0.01, freeGlide.duration);
          if(freeGlide.handover)stopHere();
          cancelPassage();
          freeGlide = null;
          if (arriveKey && freeDomain === 'solar' && prog >= 0.42) {
            enterSolarFocusFromPose(arriveKey);
          } else if (arriveKey) {
            clearSolarFocus({ hideCard: true });
          }
        }
        if (freeDomain === 'solar' && solarFocus) {
          solarFocus.tAz -= dx * 0.0056;
          solarFocus.tEl = clamp(solarFocus.tEl + dy * 0.0048, -1.46, 1.46);
        } else {
          if(dx||dy){
            releaseDiscoveryView();
            if(course){releaseCourse();freeVel.setScalar(0)}
          }
          // A single coalesced swipe can span the whole screen. During the
          // exercise leave the disc in view for the two flight directions.
          const gain = lesson ? Math.min(.0042, .14 / Math.max(1, Math.hypot(dx, dy))) : .0042;
          const previousPitch = freeEuler.x;
          freeEuler.y -= dx * gain;
          freeEuler.x = clamp(freeEuler.x - dy * gain, -1.48, 1.48);
          lesson?.turn(-dx * gain, freeEuler.x - previousPitch);
        }
      } else if (mode === 'film') {
        filmLook.tYaw = clamp(filmLook.tYaw - dx * 0.0022, -0.55, 0.55);
        filmLook.tPitch = clamp(filmLook.tPitch - dy * 0.0018, -0.35, 0.35);
      }
    } else if(mode==='free'&&freeDomain==='cosmic'&&ev.pointerType!=='touch'&&!hud.flightPractice){
      // Also during a flight, so that a key after it asks at the place of the pointer.
      skyX=ev.clientX;skyY=ev.clientY;
      if(course&&!keys.f&&!keys.b&&performance.now()-lastZoom>240&&
         (!Number.isFinite(course.x)||Math.hypot(skyX-course.x,skyY-course.y)>12))releaseCourse();
      const star=!freeGlide&&!chart.current&&!realGalaxiesVisible&&hud.exploreLabels&&hud.pointAtStar?.(ev.clientX,ev.clientY);
      overStar=!!star;
      if(star)chartUI.hideHover();
      const hand=star||chartUI.hover(ev.clientX,ev.clientY,camera);
      if(star)stage.request(2);
      const cursor=hand?'pointer':'grab';
      if(canvas.style.cursor!==cursor)canvas.style.cursor=cursor;
    } else if (mode === 'free' && freeDomain === 'solar' && activeSceneKey === 'solar' && solar?.pickBody) {
      const rect = canvas.getBoundingClientRect();
      const hit = solar.pickBody(ev.clientX - rect.left, ev.clientY - rect.top, camera, rect.width, rect.height);
      canvas.style.cursor = (hit && hit.key !== solarFocus?.key) ? 'pointer' : 'grab';
    } else if (mode === 'case' && activeCaseObj?.isAlphaCen && hypotheses?.pickStageBody) {
      const rect = canvas.getBoundingClientRect();
      const hit = hypotheses.pickStageBody(ev.clientX - rect.left, ev.clientY - rect.top, camera, rect.width, rect.height);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
    }
  });
  canvas.addEventListener('pointerup', ev => endPointer(ev, true));
  canvas.addEventListener('dblclick', () => {
    filmLook.tYaw = filmLook.tPitch = 0;
    caseOrbit.tYaw = caseOrbit.tPitch = 0; caseOrbit.tZoom = 1;
    if (mode === 'free' && freeDomain === 'solar' && solarFocus) {
      void goFreeStop(solarFocus.key, { recenter: true });
    }
  });
  canvas.addEventListener('wheel', ev => {
    ev.preventDefault();
    if (hud.flightPractice) return;
    // A mouse wheel may count in lines or pages instead of pixels.
    const turned = ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 300 : 1);
    const factor = Math.exp(turned * 0.0014);
    lastWheelDir = ev.deltaY < 0 ? -1 : (ev.deltaY > 0 ? 1 : 0);
    if (mode === 'case' || (mode === 'film' && caseFromFilm)) {
      // Natural distance multiplier: scroll in -> closer, scroll out -> exit to Milky Way.
      const maxZ = (mode === 'case' && !caseFromFilm) ? 3.6 * caseReach() : 2.4;
      zoomCase(factor, maxZ);
    } else if (mode === 'free') {
      if(courseWheel(ev))return;
      if (freeDomain === 'solar' && solarFocus && !freeGlide) {
        solarFocus.tDist = clamp(solarFocus.tDist * factor, solarFocus.minDist, solarFocus.maxDist);
      } else if (freeDomain==='cosmic'&&(chart.current||!freeGlide&&!realGalaxiesVisible&&chartAim.current?.centred)) {
        if(freeGlide)stopHere();
        const dz=clamp(ev.deltaY*(ev.deltaMode===1?16:ev.deltaMode===2?150:1),-180,180);
        _fwd.set(0,0,-1).applyQuaternion(camera.quaternion);
        const target=chart.current||chartAim.current;
        if(!target)return;
        movingCloser=dz<0;
        const reach=chartReach(target);
        const step=approachStep(target,reach,dz*(ev.ctrlKey&&!ev.deltaMode?.028:.008));
        freePos.addScaledVector(_fwd,step);
        freeVel.setScalar(0);freeBaseSmooth=-1;
        rest.wake();stage.request(2);
      } else if (!(freeDomain === 'solar' && freeGlide)) {
        // Delta-proportional fine trim (0.25x..4x) so trackpad flicks stay gentle; snaps to Auto when crossing 1.0.
        const units = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 150 : 1;
        const dy = clamp(ev.deltaY * units, -120, 120);
        const prevMul = freeMul;
        freeMul = clamp(freeMul * Math.exp(-dy * 0.0014), 0.25, 4.0);
        if ((prevMul - 1.0) * (freeMul - 1.0) < 0 && Math.abs(freeMul - 1.0) < 0.08) freeMul = 1.0;
        hud.setFreeMul(freeMul);
      }
    }
  }, { passive: false });

  // A picture to keep shows one view. At rest it is the finished image on the screen. In any other frame
  // the galaxy holds light from earlier views, so all of it is drawn anew. The visitor may have moved a
  // finished view since the last frame. Only the draw tells, and then a second one is needed.
  function savedFrame() {
    // A picture that is kept has every line, also where the moving view has fewer.
    savingPicture = true;
    savedView();
    still.take();
    savingPicture = false;
  }
  function savedView() {
    // A galaxy whose measured map is just fading in shows that map alone.
    cosmic.settleNeighbours();
    const finished = cosmic.galaxySettled;
    if (!finished) forgetPast();
    stage.draw(0, 0);
    if (!finished || cosmic.galaxySettled) return;
    forgetPast();
    stage.draw(0, 0);
  }

  built();
  return {
    get mode() { return mode; },
    /** For 'Listen': tells the story of this star from the start, unless it was left meanwhile. */
    tellCase(id) {
      const cue = narration.caseCues?.[id];
      if (!cue || activeCaseObj?.id !== id || mode !== 'case' && !caseFromFilm) return;
      if (starFirst >= 0) endStarFirst();
      audio.playCueVoice(cue, 0, 'case');
    },
    tellFlight(cue) { audio.voiceLevels[cue.id] = cue.lufs; audio.playCueVoice(cue, 0, 'guide'); rest.wake(); },
    get time() { return time; },
    get paused() { return isPaused; },
    get stage() { return stage; },
    get activeScene() { return stage.scene; },
    get activeSceneKey() { return activeSceneKey; },
    get camera() { return camera; },
    get tone() { return tone; },
    get glare() { return glare; },
    get renderer() { return renderer; },
    get speedKmS() { return lastSpeedKmS; },
    get dimensions() { return dimensions; },
    get galaxyGovernor() { return cosmic.galaxyGovernor; },
    // Set this to false before exporting single frames.
    get galaxyTemporal() { return cosmic.galaxyTemporal; },
    set galaxyTemporal(value) { cosmic.galaxyTemporal = value; },
    get cadenceGovernor() { return cadence; },
    get keys() { return keys; },
    get caseOrbit() { return caseOrbit; },
    get casePhase() { return casePhase; },
    get caseStagePhase() { return caseStagePhaseSmooth; },
    get caseUnwrappedPhase() { return caseUnwrappedSmooth; },
    get caseAutoTrack() { return caseAutoTrack; },
    get freePos() { return freePos; },
    get freeDomain() { return freeDomain; },
    getStarView() {
      return captureStarView({
        mode, freeDomain, activeSceneKey, realGalaxiesVisible,
        inFlight: !!(freeGlide || enteringStar), sightline: !!sightline,
        viewingNebula: focusNebula && freePos.distanceTo(focusNebula) < focusNebula.widthUnits * 6,
        distanceToSun: Math.hypot(freePos.x-SOLAR_X,freePos.y-SOLAR_Y,freePos.z-SOLAR_Z),
        // A copy, because the list is searched later and the filter can change until then.
        entries: [...cosmic.visibleWalkableEntries], camera, position: freePos
      });
    },
    seek,
    setMode,
    warpToCase,
    openCaseDirect,
    inspectFullCase(id) {
      isPaused = true;
      caseFromFilm = false;
      activeAct6Id = null;
      activeAct6Morph = null;
      activeAct6MorphInit = false;
      activeCaseModelOverride = null;
      audio.stopVoice();
      const cs = getCaseById(id) || activeCaseObj;
      if (cs) void openCaseDirect(cs, { fromFilm: false });
    },
    goFreeStop,answerVisit,stopHere,previousView,
    releasePractice(cancel) {
      if (cancel) stopHere();
      releaseCourse();
      freeVel.setScalar(0);
      freeHoldSec = 0;
      forgetPointer();
    },
    leaveExplore(){
      if(mode!=='free')return false;
      if(stopHere())return true;
      if(freeDomain==='cosmic'&&trail.length){void previousView();return true}
      setMode('film');isPaused=true;
      return true;
    },
    async renderObservation(field,canvas,signal){
      try{return await cosmic.renderPlate(renderer,field,canvas,signal)}
      finally{if(!stage.disposed)stage.request(2)}
    },
    get surveySelection(){return chart.current?.record??null},
    get surveyAim(){return chartAim.current?.record??null},
    centreGalaxy:chartUI.centreHere,
    get surveyUsage(){return chart.stats},
    resetFreeSpeed: () => resetFreeSpeed(true),
    clearSolarFocus,
    get hasSolarFocus() { return !!solarFocus; },
    get solarFocusKey() { return solarFocus?.key || null; },
    /** Distance to the chosen body in its own radii. Null without one, and 0 on the way to it. */
    get solarFocusRadii() { return solarFocus ? freeGlide ? 0 : solarFocus.dist / solarFocus.worldR : null; },
    showDaylight,
    // Whether this view of Earth is on screen without its clouds.
    clearSky: key => (key === 'earth_solar' ? solar : key === 'earth' ? earthGaia : null)?.hasClouds === false,
    // Whether the measured rings or heights of this body are on screen. Until then the card promises neither.
    measured: key => !!solar?.measured?.(key),
    // The picture of this body at this moment, for words that change between two frames.
    pictureState,
    // What this body still lacks, loading or failed: '', 'map' or 'model'.
    // For a neighbour galaxy 'awaited' or 'painted' while a painted model stands in for its measured map.
    missingPart: key => {
      if (key !== 'earth') return cosmic?.neighbourPart?.(key) || solar?.missingPart(key, true) || '';
      return (pictureState(key) ?? 'ready') === 'ready' ? '' : 'map';
    },
    async setVenusView(id) {
      const shown = solar?.setVenusView ? await solar.setVenusView(id) : null;
      refreshApproach();
      return shown;
    },
    async setJupiterView(id) {
      const shown = solar?.setJupiterView ? await solar.setJupiterView(id) : null;
      refreshApproach();
      return shown;
    },
    toggleSolarOrbits() {
      moonLightDue=0;
      if (!solar?.setOrbitsPaused) return false;
      const p = solar.setOrbitsPaused(!solar.orbitsPaused);
      hud.setSolarOrbitPaused?.(p);
      return p;
    },
    setStageFocus(mode) {
      return focusStage(mode);
    },
    getStageFocus() { return hypotheses?.getStageFocus?.() ?? null; },
    getStageClock() { return hypotheses?.getStageClock?.() ?? null; },
    setStageYear(year) { rest.wake(); hypotheses?.setStageYear?.(year); },
    /** Draw again after a change that no input event announces, such as a new size of the card. */
    wakeView() { rest.wake(); if (!stage.disposed) stage.request(2); },
    /** One more picture. A view at rest stays at rest unless that picture finds something to do. */
    redraw() { if (!stage.disposed) stage.request(1); },
    // Fewer frames a second, fewer lines while something moves, and an earlier rest.
    get saving() { return saving; },
    setSaving(on) { saving = !!on; pacing.touch(); this.wakeView(); return saving; },
    // For the tests: 'full', 'half' or 'still', and whether the picture has fewer lines now.
    get calmLevel() { return calmLevel; },
    get softened() { return flightDetail.soft; },
    /** The clock of the stars around Sagittarius A*. False for every other scene, which has a player of its own. */
    toggleStageClock() {
      if (activeCaseObj?.id !== 'SGR_A' || caseFromFilm) return false;
      if (hypotheses?.getStageFocus?.() === 'orbits') hypotheses.setStagePaused(!hypotheses.isStagePaused());
      return true;
    },
    get reducedMotion() { return reduced; },
    toggleStageOrbits() { return hypotheses?.setStagePaused?.(!hypotheses?.isStagePaused?.()) ?? false; },
    setMapFilter(f) {
      applyMapFilter(f);
      // Whoever stands before a star of another kind sees the chosen one from the Milky Way.
      if (mode === 'free' && locatedStar && leftOut(locatedStar.caseObj)) void goFreeStop('discover');
    },
    get mapFilter() { return mapFilter; },
    get visibleWalkableCount() { return cosmic.visibleWalkableCount || 0; },
    setCaseModelOverride(modelId) {
      if (!activeCaseObj || activeCaseObj.isContext) return;
      const next = modelId ? String(modelId) : null;
      if (next === activeCaseModelOverride) return;
      activeCaseModelOverride = next;
      // When switching to a physical hypothesis while sitting on a flat baseline, jump to the event center
      // so the viewer immediately sees the morphed 3D animation in action.
      if (next && !caseFromFilm && !hud.isComparing) {
        const [w0, w1] = hud.getLcWindow(activeCaseObj);
        const real = getRealLc(activeCaseObj);
        const landP = clamp((getLandingDay(activeCaseObj, real) - w0) / Math.max(1, w1 - w0), 0.002, 0.998);
        if (EVENTS.has(next)) casePhase = eventStart(landP);
        else if (Math.abs(casePhase - landP) > 0.06) casePhase = landP;
        if (casePhase === landP) caseFoldPhase = 0.5;
        casePauseHold = Math.min(casePauseHold, 0.35);
      }
      casePhaseSnap = true;
      caseLastEventIdx = -1;
      caseFluxInit = false;
      refreshExample(hypotheses,activeCaseObj);
      hud.setModelOverrideState?.(activeCaseModelOverride, { fromFilm: caseFromFilm });
      morphVeil = Math.max(morphVeil, 0.72);
      stage.request(2);
    },
    refreshActiveCaseLc() {
      if (!activeCaseObj || activeCaseObj.isContext) return;
      dipCache.delete(activeCaseObj.id); dipCache.delete(activeCaseObj.id + '+');
      const real = getRealLc(activeCaseObj);
      if (real && hypotheses) {
        hypotheses.setCase(getEffectiveCase(activeCaseObj));
        const [w0, w1] = hud.getLcWindow(activeCaseObj);
        const landDay = getLandingDay(activeCaseObj, real);
        casePhase = clamp((landDay - w0) / Math.max(1, w1 - w0), 0.002, 0.998);
        if (!caseFromFilm && EVENTS.has(activeCaseModelOverride)) casePhase = eventStart(casePhase);
        casePhaseSnap = true;
        caseLastEventIdx = -1;
        caseFoldPhase = 0.5;
        caseFluxInit = false;
      }
      stage.request(2);
    },
    setRealGalaxiesVisible: setSurveyMode,
    chooseStars,lookFromSun,
    onStarSets(f){starSetsListeners.push(f);tellStarSets();},
    set starBackdrop(v){starBackdrop=clamp(v,0,1);stage.request(2);},
    get starSets(){return cosmic.starSets;},
    get cataloguePreview(){return !cosmic.catalog||cosmic.catalog.mode==='preview';},
    get resting(){return rest.idle},
    get proof(){return proof},
    get freeStopKey() { return freeStopKey; },
    get openStar() { return mode === 'case' ? activeCaseObj?.id ?? null : null; },
    get inFlight() { return !!freeGlide||!!chart.waiting; },
    get realGalaxiesVisible() { return realGalaxiesVisible; },
    get realGalaxiesInfo() { return cosmic.realGalaxiesInfo; },
    /** Rings around the Sun at 5, 10 and 20 thousand light years. */
    setRings(on) { rings = !!on; stage.request(2); },
    /** The lines that show how the disc of the Milky Way is warped. */
    setDiscWarp(on) { discWarp = !!on; stage.request(2); },
    get allStars() { return allStars; },
    get prewarmState() {
      return { lean, small, loaded:!!hypotheses, ...prewarmer.state,
        solarWarmed:solarWarmed && !repeatWarm.solar && !stage.lost,
        earthGaiaWarmed:earthGaiaWarmed && !repeatWarm.earth && !stage.lost };
    },
    togglePlay() { isPaused = !isPaused; if (!isPaused && time >= duration) rewind(); stage.request(); return !isPaused; },
    setPaused(v) { isPaused = !!v; stage.request(); },
    setRate(r) { rate = r; },
    comparisonAt(u,a,b) {
      if(mode!=='case'||!activeCaseObj||activeCaseObj.isContext||activeCaseObj.is_artefact||
        !hypotheses||!Number.isFinite(u)||!(a<b))return null;
      const ev=sampleRealEvent(activeCaseObj,u,a,b,{
        sweepSpan:b-a,daysPerSec:(b-a)*getCasePlayRate(hud.isLcZoomed),scrubbing:true
      });
      // Only the illustrative envelope is sampled. Never use interpolated
      // photometry as a value for a visit or as a model prediction.
      return hypotheses.getFluxAt(ev.stagePhase,getEffectiveCase(activeCaseObj))?.g??null;
    },
    scrubPhase(u, { showGuide = true } = {}) {
      casePhase = clamp(u, 0, 1);
      casePhasePlaying = false;
      casePauseHold = 0;
      casePhaseSnap = true;
      caseLastEventIdx = -1;
      if (showGuide) orbitHintTimer = 1.25;
      hud.setPhasePlayLabel(false);
    },
    setScrubbing(v) {
      caseScrubbing = !!v;
      if (caseScrubbing) orbitHintTimer = 1.25;
    },
    preserveLcDay(oldWin, newWin) {
      const tCur = oldWin[0] + casePhase * Math.max(1e-6, oldWin[1] - oldWin[0]);
      casePhase = clamp((tCur - newWin[0]) / Math.max(1e-6, newWin[1] - newWin[0]), 0.002, 0.998);
      casePhaseSnap = true;
    },
    togglePhasePlay() {
      casePhasePlaying = !casePhasePlaying;
      if (casePhasePlaying) {
        casePauseHold = 0;
        caseAutoTrack = true;
        hud.setPhaseTrackState?.(true);
        if (activeCaseObj && !caseFromFilm) {
          const real = getRealLc(activeCaseObj);
          const hasReal = !!(real && Array.isArray(real.t_day) && real.t_day.length > 0);
          // Respect the viewer's current Zoom/Full choice; rewind before event onset only if near window ends or landing.
          const [zw0, zw1] = hud.getLcWindow(activeCaseObj);
          const landP = clamp((getLandingDay(activeCaseObj, real) - zw0) / Math.max(1, zw1 - zw0), 0, 1);
          if (casePhase > 0.86 || casePhase < 0.04 || Math.abs(casePhase - landP) < 0.03) {
            casePhase = hasReal ? 0.12 : 0.16;
            casePhaseSnap = true;
            caseLastEventIdx = -1;
          }
        }
      }
      hud.setPhasePlayLabel(casePhasePlaying);
      return casePhasePlaying;
    },
    togglePhaseTrack() {
      caseAutoTrack = !caseAutoTrack;
      hud.setPhaseTrackState?.(caseAutoTrack);
      return caseAutoTrack;
    },
    closeCase() { activeCaseModelOverride = null; leaveCase(activeCaseObj); },
    /** Stop the narration of the open card, also one that is about to start or waits for the sound. */
    hushCase() {
      if (caseVoiceTimer) { clearTimeout(caseVoiceTimer); caseVoiceTimer = null; }
      tellStar = null;
      audio.stopVoice();
      caseSubText = '';
      caseSubCueId = null;
      hud.setCaseSubtitle('');
    },
    /** Show the star of the open card with nothing in front of it, and put a chosen model back to the observation. */
    bareCase(on) {
      if (on) this.setCaseModelOverride(null);
      if (caseBare === !!on) return;
      caseBare = !!on;
      if (activeCaseObj && !activeCaseObj.isContext && !OBSERVATIONAL_DIP_STAGES.has(activeCaseObj.stageType)) refreshExample(hypotheses, activeCaseObj);
      stage.request(2);
    },
    get docEdition() { return docEdition; },
    prepareFilm,
    get filmPrepPending() { return filmPending(); },
    get filmPrepPct() { return filmPrepPct; },
    whenFilmPrepared() { return filmPending() ? filmPrepared() : null; },
    setDocEdition(ed) {
      const next = ed === 'deep' && FEATURES.deepDive ? 'deep' : 'story';
      if (next === docEdition) return docEdition;
      // The two editions show other views at the same time of the film.
      if (mode === 'film') forgetPast();
      docEdition = next;
      activeAct6Id = null;
      activeAct6Morph = null;
      activeAct6MorphInit = false;
      activeCaseModelOverride = null;
      if (mode === 'film') {
        audio.stopVoice();
        audio.notifySeek?.();
      }
      hud.setDocEdition?.(docEdition);
      // The other edition shows different Act 6 stages: link them before Play (Start Gate) as well.
      if (filmPrep && hypotheses) queueFilmPrep(async () => { await warmHypFilmStages(hypotheses); waitForLinks(); });
      stage.request(2);
      return docEdition;
    },
    get skyHiRes() { return !!sky.isHiRes; },
    async captureScreenshot({ withCaption = true } = {}) {
      // Draw first. The caption then describes exactly the frame that is saved.
      savedFrame();
      const { slug, subject, credit } = pictureCaption();
      const safeSlug = slug.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'view';
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      const filename = `when-stars-grow-dark-${safeSlug}-${stamp}.png`;
      const res = await captureCanvasPng(canvas, {
        filename,
        prefix: 'WHEN STARS GROW DARK',
        subject,
        credit,
        // The pictures and data of others may only be shown with their credit.
        withCaption: withCaption || !!credit
      }).catch(error => {
        // The caption carries the credit of the pictures. A window with no room
        // for it at any size saves nothing and says so.
        if (!(error instanceof RangeError)) throw error;
        hud.flashScreenshot?.('', 'Enlarge the window to save a picture');
      });
      if (!res) return null;
      if (res.blob) hud.flashScreenshot?.(filename);
      return { width: res.width, height: res.height, filename: res.filename, bytes: res.bytes };
    },
    async ensureAllScenes() {
      // Only the automated checks ask for this. They compare finished pictures, so they alone wait for the images.
      const scenes = await Promise.all([ensureSolar(), ensureEarthGaia(), ensureHypotheses()]);
      await Promise.all(scenes.map(scene => scene?.pictures));
    },
    async waitFrames(n = 2) {
      for (let i = 0; i < n; i++) await nextFrame();
    },
    dispose() {
      clearGateTimer();
      dropPinFlight();
      chartUI.dispose();
      audio.dispose();
      stage.dispose();
    }
  };
}
