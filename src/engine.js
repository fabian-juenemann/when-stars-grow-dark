// Core Salt 2.0 WebGL Documentary Engine:
// - Native HiDPI 1920x914 via LensPass.setSubrect(true) + Stage.setSubrect(...)
// - 64-bit Float64 galactocentric camera coordinates (RTE double-single star cloud)
// - Silent background streaming of Solar System, Earth/Moon & MIT Gaia GLB during Act 1
// - Seamless exponential warp flight to any highlight case (with live km/s -> Mly/s readout)
// - Scale-aware Free-Flight exploration & 7-act documentary timeline + interactive 3D Star Map

import * as T from 'three';
import { Stage } from '/saltkit/engine/runtime.js';
import { createStagePrewarmer } from '/saltkit/engine/prewarm.js';
import { compileForTarget, passTarget } from '/saltkit/engine/context.js';
import { captureCanvasPng } from '/saltkit/engine/screenshot.js';
import { createCubemapSky } from '/saltkit/engine/cubemap-sky.js';
import { features, chooseProfile } from '/saltkit/engine/capabilities.js';
import { DeviceBudget } from '/saltkit/engine/device-budget.js';
import { LensPass } from '/saltkit/engine/lens.js';
import { LensGlare } from '/saltkit/engine/glare.js';
import { ImageBank } from '/saltkit/engine/image-bank.js';
import { imagePolicy } from '/saltkit/engine/image-policy.js';
import { Panorama } from '/saltkit/engine/travel-camera.js';
import { ScaleTrack } from '/saltkit/engine/scale-track.js';
import { clamp, smooth, lerp, damp, MiB } from '/saltkit/engine/math.js';
import { fitVerticalFov, computePixelBudget } from '/saltkit/engine/viewport.js';
import {
  SITE, STATS, FEATURES, GALAXY_RADIUS_LY, SOLAR_X, SOLAR_Y, SOLAR_Z,
  KM_PER_AU, KM_PER_LY, fmtInt
} from './config.js';
import { createCosmicScene } from './scene-cosmic.js';
import { createSpaceEnv } from './scene-earth-gaia.js';
import { ESA_CONTEXT, SUN_LANDMARK, ALPHA_CEN_LANDMARK } from './esa-context.js';
import { SCALE_GIANTS_LANDMARK } from './stage-scale-giants.js';
import { FILTER_BY_KEY, OBSERVATIONAL_DIP_STAGES } from './pk1895-data.js';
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
// Measured ElevenLabs character-alignment map for audio/s01_01_story.mp3 (47.20 s) -> act1Track (0.10..11.80 s)
// Holds outside the CMB sphere (full sphere cleanly framed, d ~ 1880 -> 1700) until "impossible to see or measure." ends (27.39 s).
const S01_01_MAP = [
  [0.00,  0.10], // after 2.5 s quiet opening: "The observable universe." (matches C1 slope of 0.10 * u^2)
  [3.04,  0.34], // "Ninety-three billion light-years across..."
  [10.39, 0.80], // "It is a sphere because light has a finite speed..."
  [19.80, 1.24], // "Vastly more may lie beyond that edge" (outer ghostly web fades in)
  [27.80, 1.48], // "impossible to see or measure." (outer ghostly web fades back out)
  [28.84, 2.40], // "Inside, galaxies weave across the cosmic web,"
  [32.48, 4.90], // "gathering into vast clusters like frost in the dark."
  [36.82, 7.40], // "Each faint point holds billions of suns, burning in silence."
  [41.91, 9.80], // "Drifting inward, through the local group,"
  [44.80, 10.95], // "past Andromeda,"
  [47.20, 11.80]  // "towards home."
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

// Act 7 Your Turn pull-out into interactive Star Map (t = 242..270 s)
const finaleTrack = new ScaleTrack([
  [242,  0.30,   0.85,  0.24,  SOLAR_X, SOLAR_Y, SOLAR_Z, 48, 0.00],
  [254,  1.42,   1.08,  0.32,  0.20,    0.000,   0.00,    46, 0.00],
  [270,  2.55,   1.16,  0.26,  0.08,   -0.060,   0.00,    45, 0.00]
], { log: [0] });

export async function createEngine(canvas, {
  narration,
  cases,
  shortlist = [],
  manifest,
  lightcurves = null,
  getLightcurve = null,
  ensureFullLightcurves = null,
  ensureZtfLightcurves = null,
  hud,
  audio,
  start = 0,
  paused = false,
  lean = false,
  initialEdition = 'story',
  prepareAudioEarly = null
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
  const caps = features(canvas, { context: renderer.getContext() });
  const profile = chooseProfile(caps);
  lean = lean || profile.name === 'low';
  const reduced = !!(caps.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches);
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
  // Keep the unmodified camera shader for frames with no glare sources. Both
  // materials use the same live exposure, grading, bloom and viewport uniforms.
  const withGlare = lens.final;
  const { vertexShader, fragmentShader, uniforms, defines } = withGlare;
  const withoutGlare = new T.ShaderMaterial({
    name: 'Camera without glare', vertexShader, fragmentShader, uniforms, defines,
    depthTest: false, depthWrite: false
  });
  const glare = new LensGlare({ maxLights: 1, lean }).attach(lens);
  stage.own({ dispose() {
    lens.final = withGlare;
    glare.dispose();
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
  const images = new ImageBank({ bytes: (tiny ? 160 : small ? 300 : 540) * MiB, ...imagePolicy(manager, caps), maxWidth: tiny ? 1024 : small ? 2048 : 4096 });
  stage.own(images);

  // Both Earth scenes read only .r from these linear maps. Keep every texel and
  // mip level at its original precision, without allocating three unused channels.
  const singleChannelMaps = new Set(['space/earth-clouds.webp', 'space/earth-water.webp', 'space/moon-height.webp']);
  async function loadTex(relPath, srgb = true, width = 4096, opts = {}) {
    const url = (relPath.startsWith('/') || relPath.startsWith('./') || relPath.startsWith('http'))
      ? relPath : SITE.mediaRoot + relPath;
    const isGlobe = opts.globe ?? relPath.startsWith('space/');
    const isTiled = opts.tiled ?? relPath.includes('materials/');
    const cap = tiny ? 1024 : small ? 2048 : 4096;
    let w = Math.min(width, cap, renderer.capabilities.maxTextureSize);
    let h = opts.height ?? (isGlobe ? w / 2 : w);
    let lease = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        lease = images.acquire(url, {
          width: Math.max(256, Math.round(w)),
          height: Math.max(128, Math.round(h)),
          srgb,
          wrapX: isGlobe || isTiled,
          wrapY: isTiled
        });
        break;
      } catch (err) {
        if (!(err instanceof RangeError) || w <= 256) throw err;
        w = Math.max(256, Math.floor(w / 2));
        h = Math.max(128, Math.floor(h / 2));
      }
    }
    const map = await lease.ready;
    // The three uncompressed, linear masks use the red channel exclusively.
    if (!srgb && !map.isCompressedTexture && map.type === T.UnsignedByteType &&
        map.format === T.RGBAFormat && singleChannelMaps.has(relPath)) map.format = T.RedFormat;
    if (opts.anisotropy) map.anisotropy = Math.min(opts.anisotropy, maxAniso);
    return map;
  }

  hud.setProgress(24, 'Loading Milky Way skybox...');
  // Warm both display variants here, including on synchronous WebGL drivers.
  const screenQuad = new T.PlaneGeometry(2, 2).deleteAttribute('normal');
  const skyMap = (await Promise.all([
    loadTex('space/galaxy-2k.webp', true, 2048, { anisotropy: maxAniso }),
    lens.warmup(stage),
    compileForTarget(renderer, new T.Mesh(screenQuad, withoutGlare), camera, undefined, null)
  ]).finally(() => screenQuad.dispose()))[0];
  // Fix Three.js SphereGeometry BackSide longitude mirroring so l=+90 (Cygnus) sits on +Z (left of GC -X)
  skyMap.wrapS = T.RepeatWrapping;
  skyMap.repeat.set(-1, 1);
  skyMap.offset.set(1, 0);
  const fallbackPano = new Panorama(skyMap, { pitch: 0, yaw: Math.PI, roll: 0 });
  // Exact J2000 Galactic -> Ecliptic rotation (tilt = 60.19 deg) applied in Solar System & Earth/Gaia scenes
  const GAL_TO_ECLIPTIC_QUAT = new T.Quaternion(-0.334191, 0.576906, 0.37382, 0.64479);
  let skyCubeTex = null;
  let resolveSkyReady = null;
  let cosmicRef = null;
  const skyReady = (!small && renderer.capabilities.maxTextureSize >= 2048)
    ? new Promise(r => { resolveSkyReady = r; })
    : Promise.resolve();
  // Off-main-thread decode for large <img> textures: createImageBitmap() decodes on a worker and the
  // GL upload of a decoded bitmap is ~10x cheaper than texSubImage2D(<img>) (2048 px face: 83 -> 9 ms,
  // boot: ~520 ms single long task for the 6 sky faces). Pixels are identical: three r187 uploads sRGB
  // <img> with UNPACK_COLORSPACE_CONVERSION = NONE, which equals colorSpaceConversion 'none'.
  // The original <img> elements are put back right after the upload (context-restore keeps working)
  // and the bitmaps are closed, so no extra CPU-side copy stays resident.
  async function uploadViaBitmap(tex) {
    // Safari < 17 and older Firefox ignore imageOrientation: 'flipY' - keep flipY textures (e.g. CMB) on the <img> path.
    if (!tex || tex.flipY || typeof createImageBitmap !== 'function' || stage.disposed) return false;
    const isArr = Array.isArray(tex.image);
    const src = isArr ? tex.image.slice() : [tex.image];
    if (!src.length || !src.every(im => typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement && im.naturalWidth > 0)) return false;
    const props = renderer.properties.get(tex);
    if (props.__version === tex.version) return false; // already on the GPU
    let bmps;
    try {
      const opts = { imageOrientation: tex.flipY ? 'flipY' : 'from-image', premultiplyAlpha: tex.premultiplyAlpha ? 'premultiply' : 'none', colorSpaceConversion: 'none' };
      bmps = await Promise.all(src.map(im => createImageBitmap(im, opts)));
    } catch { return false; }
    // A frame may have uploaded the <img> meanwhile (or the stage died): then just drop the bitmaps
    const swapped = isArr ? !Array.isArray(tex.image) || tex.image.some((im, i) => im !== src[i]) : tex.image !== src[0];
    if (stage.disposed || swapped || props.__version === tex.version) {
      bmps.forEach(b => b.close());
      return false;
    }
    tex.image = isArr ? bmps : bmps[0];
    try { renderer.initTexture(tex); } catch { /* ignore */ }
    tex.image = isArr ? src : src[0];
    bmps.forEach(b => b.close());
    return true;
  }
  let skyPrep = null;
  let skyWarmed = false;
  const warmSkyCubemap = () => {
    if (skyWarmed || stage.disposed || !skyCubeTex) return;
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
  const sky = createCubemapSky({
    fallback: fallbackPano,
    path: `${SITE.assetRoot}sky/`,
    gainScale: 1.52,
    enabled: !small && renderer.capabilities.maxTextureSize >= 2048,
    renderOrder: -480,
    name: 'Milky Way 8K Cubemap',
    onUpgrade: (cube) => {
      skyCubeTex = cube || null;
      const p = uploadViaBitmap(skyCubeTex).catch(() => false).finally(() => { if (skyPrep === p) skyPrep = null; });
      skyPrep = p;
      p.then(() => {
        resolveSkyReady?.();
        if (typeof requestIdleCallback === 'function') requestIdleCallback(warmSkyCubemap, { timeout: 600 });
        else setTimeout(warmSkyCubemap, 40);
      });
    }
  });
  stage.own(sky);

  hud.setProgress(52, 'Building cosmic web & 46,337-star map...');
  const cosmic = createCosmicScene({ lean, cases, deferCatalog: !!manifest?.hasReleaseCatalog });
  cosmicRef = cosmic.scene;
  stage.own(cosmic);

  const allStars = [...cases, ...shortlist];
  cosmic.setWalkableStars?.(allStars);
  if (manifest?.hasReleaseCatalog) {
    await cosmic.tryLoadRealCatalog(SITE.dataRoot, true, cases, shortlist);
  }

  // Documentary narration edition: 'story' (default, accessible, 3 Act VI stars) vs 'deep' (verbatim pk1895, 4 Act VI stars)
  let docEdition = initialEdition === 'deep' && FEATURES.deepDive ? 'deep' : 'story';
  const getActiveCues = () => (docEdition === 'story' && Array.isArray(narration.cuesStory) && narration.cuesStory.length)
    ? narration.cuesStory
    : narration.cues;
  hud.setDocEdition?.(docEdition);

  // Dynamic Act 6 guided showcase windows: Deep Dive keeps untouched pk1895 act_vi_order = 1..4;
  // Story uses the curated 3-star arc (narration.storyAct6) so every cut shifts colour, shader and story beat.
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
  const ACT6_CASES_STORY = (Array.isArray(narration.storyAct6) && narration.storyAct6.length)
    ? narration.storyAct6.map((spec, i) => {
        const cs = allStars.find(c => String(c.source_id || c.id) === String(spec.source_id));
        const fb = ACT6_CASES_DEEP[i] || ACT6_CASES_DEEP[0];
        if (!cs) return fb;
        const tf = Number.isFinite(cs.t_first_marked) ? cs.t_first_marked - 90 : null;
        const tl = Number.isFinite(cs.t_last_marked) ? cs.t_last_marked + 90 : null;
        return {
          id: cs.id,
          start: spec.start,
          end: spec.end,
          tStart: tf != null ? Math.max(1660, tf) : 1750,
          tEnd: tl != null ? Math.min(3675, tl) : 3620,
          morphModel: spec.morphModel || fb?.morphModel || null,
          morphAt: spec.morphAt ?? 0.56
        };
      }).filter(Boolean)
    : ACT6_CASES_DEEP;
  const getAct6Cases = () => (docEdition === 'story' ? ACT6_CASES_STORY : ACT6_CASES_DEEP);

  // Lazy background-streamed scene modules (loaded strictly sequentially while user watches Start Gate / Act 1!)
  let solar = null, solarPromise = null, solarWarmed = false;
  let earthGaia = null, earthGaiaPromise = null, earthGaiaWarmed = false;
  let hypotheses = null, hypPromise = null;
  let filmTimeScaleSmooth = 1.0;
  let act1SyncOffset = 0.0;
  let storyAct1CamT = -1;
  let solarSyncOffset = 0.0;
  let lastSolarU = 0.0;

  // Single source of truth for compressed outer cosmic distances (linear 1 unit = 50 kly across Local Group,
  // smooth log-linear ramp from 58 -> Virgo ~54 Mly at 82 -> Planck CMB ~46.5 Gly at 560).
  function formatCosmicDistance(dUnits, px, py, pz) {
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
    chunk.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints) && o.geometry) meshes.push(o); });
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
      drawSlice(chunk, slice, sceneObj, passTarget(stage));
      await nextFrame();
    }
  }

  // Upload all textures on a newly built scene 1-per-tick and compile EVERY shader (including initially
  // hidden subtrees) 1 chunk per tick against LensPass's HDR target - on ALL GPUs including lean mode!
  function warmSceneTexturesAndShaders(sceneObj, label, isActiveFn) {
    if (stage.disposed || !sceneObj || !renderer) return Promise.resolve();
    const seen = new Set();
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'emissiveMap', 'alphaMap', 'envMap'];
    const chunks = [];
    for (const child of sceneObj.children) {
      if (!child || child.name === 'NASA spacecraft geek landmarks (lazy)') continue;
      if (child.isLight) continue;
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
    return new Promise(resolve => {
      let tIdx = 0;
      let cIdx = 0;
      const pump = () => {
        if (stage.disposed || isActiveFn?.()) { resolve(); return; }
        if (tIdx < textures.length) {
          // <img> textures decode off-thread first; bitmaps/data/canvas textures keep the direct upload
          const t = textures[tIdx++];
          uploadViaBitmap(t).catch(() => false).then(ok => {
            if (!ok && !stage.disposed && !isActiveFn?.()) {
              const props = renderer.properties?.get?.(t);
              if (!props || props.__version !== t.version) {
                try { renderer.initTexture(t); } catch { /* ignore */ }
              }
            }
            setTimeout(pump, gap(stepMs));
          });
          return;
        }
        if (cIdx < chunks.length && renderer.compileAsync) {
          const chunk = chunks[cIdx++];
          const job = compileChunkForcedVisible(chunk, sceneObj, passTarget(stage));
          if (job && typeof job.then === 'function') {
            job.then(() => setTimeout(pump, gap(stepMs + 8)), () => setTimeout(pump, gap(stepMs + 8)));
          } else {
            setTimeout(pump, gap(stepMs + 8));
          }
          return;
        }
        resolve();
      };
      setTimeout(pump, gap(label === 'solar' ? 80 : 120));
    });
  }

  // A spacecraft model that arrives during Solar free flight is readied before its first visible frame:
  // textures uploaded, programs linked, then its buffers drawn into a single pixel in slices
  // (drawRehearsalSliced). Models arrive together, so they are readied one after another: the per-frame
  // budget then holds for all of them, not per model.
  let solarModelQueue = Promise.resolve();
  function prepareSolarModel(obj) {
    const job = solarModelQueue.then(() => prepareSolarModelNow(obj));
    solarModelQueue = job.catch(() => {});
    return job;
  }
  async function prepareSolarModelNow(obj) {
    if (stage.disposed || !renderer || !obj) return;
    const sceneObj = solar?.scene;
    if (!sceneObj) return;
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
    const textures = new Set();
    obj.traverse(o => {
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) for (const k of texKeys) if (m?.[k]?.isTexture) textures.add(m[k]);
    });
    for (const t of textures) {
      if (stage.disposed) return;
      const ok = await uploadViaBitmap(t).catch(() => false);
      if (!ok) {
        const props = renderer.properties?.get?.(t);
        if (!props || props.__version !== t.version) {
          try { renderer.initTexture(t); } catch { /* ignore */ }
          // GLTFLoader delivers ImageBitmaps (not <img>), so the bitmap path above declines them; one
          // synchronous upload per frame keeps a model's texture set from landing in a single frame.
          await nextFrame();
        }
      }
    }
    if (stage.disposed || !renderer.compileAsync) return;
    const rt = passTarget(stage);
    const job = compileChunkForcedVisible(obj, sceneObj, rt);
    if (job && typeof job.then === 'function') await job.catch(() => {});
    if (!stage.disposed) await drawRehearsalSliced(obj, sceneObj);
  }

  let solarFails = 0, solarRetryAt = 0;
  let bootWarming = false;
  let solarWarmP = null, earthGaiaWarmP = null;
  let hypSerialWarmed = false;
  const hypRestBlockedByFilm = () => mode === 'film' && !isPaused && (hypSerialWarmed || time < 108);
  let earthGaiaFails = 0, earthGaiaRetryAt = 0;
  let hypFails = 0, hypRetryAt = 0;
  const MAX_SCENE_FAILS = 3;

  function ensureSolar() {
    if (solar) return Promise.resolve(solar);
    if (solarFails >= MAX_SCENE_FAILS || performance.now() < solarRetryAt) return Promise.resolve(null);
    if (!solarPromise) {
      solarPromise = import('./scene-solar.js')
        .then(m => m.createSolarScene({ lean, lens, load: loadTex, maxAniso, prepareModel: prepareSolarModel }))
        .then(s => {
          solar = s;
          solarFails = 0;
          stage.own(s);
          solarWarmP = warmSceneTexturesAndShaders(s.scene, 'solar', () => activeSceneKey === 'solar')
            .then(() => { solarWarmed = true; });
          return s;
        })
        .catch(e => {
          solarPromise = null;
          if (stage.disposed || e?.name === 'AbortError') return null;
          solarFails++;
          solarRetryAt = performance.now() + 2500 * solarFails;
          console.error(`Solar scene failed (attempt ${solarFails}/${MAX_SCENE_FAILS}):`, e);
          return null;
        });
    }
    return solarPromise;
  }
  let sharedSpaceEnvRT = null;
  let lcPreloaded = false;
  function ensureEarthGaia() {
    if (earthGaia) return Promise.resolve(earthGaia);
    if (earthGaiaFails >= MAX_SCENE_FAILS || performance.now() < earthGaiaRetryAt) return Promise.resolve(null);
    if (!earthGaiaPromise) {
      earthGaiaPromise = import('./scene-earth-gaia.js')
        .then(m => m.createEarthGaiaScene({ lean, load: loadTex, maxAniso, assetRoot: SITE.assetRoot, renderer, sharedEnvRT: sharedSpaceEnvRT }))
        .then(s => {
          earthGaia = s;
          earthGaiaFails = 0;
          stage.own(s);
          earthGaiaWarmP = warmSceneTexturesAndShaders(s.scene, 'earthGaia', () => activeSceneKey === 'earthGaia')
            .then(() => { earthGaiaWarmed = true; });
          return s;
        })
        .catch(e => {
          earthGaiaPromise = null;
          if (stage.disposed || e?.name === 'AbortError') return null;
          earthGaiaFails++;
          earthGaiaRetryAt = performance.now() + 2500 * earthGaiaFails;
          console.error(`Earth/Gaia scene failed (attempt ${earthGaiaFails}/${MAX_SCENE_FAILS}):`, e);
          return null;
        });
    }
    return earthGaiaPromise;
  }
  // Background link of every hypothesis stage, film stages first (parallel-compile path only); see
  // hypRestBlockedByFilm for when it may run during the film.
  let hypRestWarm = null;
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
    for (const slot of getAct6Cases()) {
      const cs = getCaseById(slot.id);
      if (cs) keys.add(h.stageKeyFor?.(cs));
      if (slot.morphModel) keys.add(h.stageKeyFor?.({ stageType: slot.morphModel }));
    }
    return keys;
  }
  // Link the Act 6 stages the current edition shows (plus the parallax field) with zero pauses.
  async function warmHypFilmStages(h) {
    if (!h || !renderer?.compileAsync || !h.getPrewarmItems) return;
    for (const t of hypTexList) {
      const props = renderer.properties?.get?.(t);
      if (!props || props.__version !== t.version) {
        try { renderer.initTexture(t); } catch { /* ignore */ }
      }
    }
    const keys = hypFilmKeys(h);
    const burstPrewarmer = createStagePrewarmer(stage, {
      pauseMs: 0,
      compileFn: (r, obj, c, sc, rt) => compileChunkForcedVisible(obj, sc, rt)
    });
    const items = h.getPrewarmItems().filter(it => keys.has(it.key));
    await burstPrewarmer.run(items, { camera, scene: h.scene });
    // Act 6 opened its first case with a 42 ms draw plus 50-66 ms frames in Firefox (first-use uniform
    // lookups and draw-time variants). Draw each film stage once while the Start Gate is still up.
    const rt = passTarget(stage);
    for (const it of items) {
      // Only behind the Start Gate (boot prep or an edition switch there), never during playback.
      if (stage.disposed || !(bootWarming || filmPrepBusy > 0)) break;
      if (it.object) drawRehearsal(it.object, h.scene, rt);
      await nextFrame();
    }
    hypSerialWarmed = true;
  }
  // One synchronous LINK_STATUS query on the newest program waits until the GPU process has linked
  // everything queued before it, so the film never meets a half-linked program.
  function waitForLinks() {
    const progs = renderer.info?.programs;
    const last = progs && progs[progs.length - 1];
    if (last?.program) {
      const gl = renderer.getContext();
      gl.getProgramParameter(last.program, gl.LINK_STATUS);
    }
  }
  // While the Start Gate is up, quietly preload and link the scenes + first narration clip on all
  // non-lean desktop browsers so pressing Story or Explore starts immediately with zero stutter.
  async function bootWarmSerial() {
    bootWarming = true;
    const wasAdaptive = stage.adaptive;
    const keepScale = stage.budget?.scale ?? 1;
    stage.adaptive = false;
    try {
      setFilmPrepPct(8, 'Preparing scenes...');
      // Kick off CMB texture, first Story MP3, and opening piano stem cache fetch while scenes warm.
      void cosmic.preloadCmb?.();
      const firstAudioP = Promise.all([
        fetch(`${SITE.audioRoot}s01_01_story.mp3`).then(r => r.arrayBuffer()).catch(() => null),
        fetch(`${SITE.audioRoot}score-wonder.mp3`).then(r => r.arrayBuffer()).catch(() => null)
      ]);
      if (await ensureSolar()) await solarWarmP;
      setFilmPrepPct(38, 'Preparing scenes...');
      if (await ensureEarthGaia()) await earthGaiaWarmP;
      setFilmPrepPct(58, 'Preparing scenes...');
      const h = await ensureHypotheses();
      setFilmPrepPct(74, 'Preparing scenes...');
      if (h) await warmHypFilmStages(h);
      setFilmPrepPct(88, 'Finishing preload...');
      await Promise.race([Promise.all([skyReady, firstAudioP]), new Promise(r => setTimeout(r, 3500))]);
      if (serialBootWarm) waitForLinks();
    } catch { /* fall back to in-film streaming */ }
    bootWarming = false;
    setFilmPrepPct(100, 'Ready');
    if (wasAdaptive && !stage.disposed) stage.quality(keepScale, true);
  }
  function queueFilmPrep(fn) {
    filmPrepBusy++;
    filmPrep = (filmPrep || Promise.resolve()).then(fn).catch(() => {}).finally(() => { filmPrepBusy--; });
    return filmPrep;
  }
  function prepareFilm() {
    if (lean || caps.touch) return null;
    if (!filmPrep) queueFilmPrep(bootWarmSerial);
    return filmPrep;
  }
  function ensureHypotheses() {
    if (hypotheses) return Promise.resolve(hypotheses);
    if (hypFails >= MAX_SCENE_FAILS || performance.now() < hypRetryAt) return Promise.resolve(null);
    if (!hypPromise) {
      hypPromise = import('./scene-hypotheses.js')
        .then(m => m.createHypothesisStage({ lean }))
        .then(s => {
          hypotheses = s;
          hypFails = 0;
          stage.own(s);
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
            if (!bootWarming) {
              prewarmer.schedule(() => {
                if (mode !== 'film' && !stage.disposed) void warmHypFilmStages(s);
              }, { delayMs: 1500, idleTimeoutMs: 2000 });
            }
          } else if (renderer?.compileAsync && s.getPrewarmItems) {
            hypRestWarm = () => prewarmer.schedule(async () => {
              hypRestWaiting = false;
              // Not while the film plays: even with parallel compile, creating programs and uploading
              // textures costs main-thread and GPU-process time, and it cost 25-50 ms frames in the first
              // seconds of the Story. It runs behind the Start Gate, while paused, in Explore and after
              // the film, and the frame loop resumes it where it stopped. Exception: when the Start Gate
              // prep did not link the Act 6 film stages (deep links, touch, lean), the playing film links them
              // after Act 2 (ft 108 s), so Act 6 (ft 194 s) does not link them on first use.
              const shouldStop = () => activeSceneKey === 'hypotheses' || stage.disposed || hypRestBlockedByFilm();
              for (const t of texList) {
                if (shouldStop()) { hypRestWaiting = true; return; }
                const props = renderer.properties?.get?.(t);
                if (!props || props.__version !== t.version) {
                  try { renderer.initTexture(t); } catch { /* ignore */ }
                  await new Promise(r => setTimeout(r, 40));
                }
              }
              if (shouldStop()) { hypRestWaiting = true; return; }
              const items = s.getPrewarmItems();
              if (!hypSerialWarmed && !bootWarming && !(filmPrepBusy > 0)) {
                // No Start Gate prep links the film stages: link them first; the rest then waits for a
                // pause or for Explore.
                const filmKeys = hypFilmKeys(s);
                const filmDone = await filmStagePrewarmer.run(items.filter(it => filmKeys.has(it.key)), {
                  camera,
                  scene: s.scene,
                  shouldYield: shouldStop
                });
                if (!filmDone) { if (!stage.disposed) hypRestWaiting = true; return; }
                hypSerialWarmed = true;
              }
              const finished = await prewarmer.run(items, {
                camera,
                scene: s.scene,
                shouldYield: shouldStop
              });
              if (!finished && !stage.disposed) hypRestWaiting = true;
            }, { delayMs: 80, idleTimeoutMs: 600 });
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
          console.error(`Hypothesis stage failed (attempt ${hypFails}/${MAX_SCENE_FAILS}):`, e);
          return null;
        });
    }
    return hypPromise;
  }

  // State machine
  const duration = narration.duration || 270;
  let mode = 'film'; // 'film' | 'map' | 'free' | 'case'
  let time = clamp(start, 0, duration);
  let simTime = 0;
  let isPaused = paused || reduced;
  let rate = 1;
  let activeSceneKey = null;
  let mapFilter = 'default426';
  let lastFilmAct5Key = null;
  let contextVisible = true;
  let realGalaxiesVisible = false;
  let mapWarpMode = 'off'; // 'off' (shows pure warped disc edge-on) | 'on' (measurement cage)
  let activeCaseObj = null;
  let activeCaseModelOverride = null;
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
  let preCaseReturn = null;
  let activeCaseFluxRange = null;
  let focusSfxTimer = null;
  let caseVoiceTimer = null;
  const _prevFreePos = new T.Vector3();
  const _freeStepDir = new T.Vector3(0, 0, -1);
  const _actState = {
    mapMode: -1, selectedIdx: -1, hoveredIdx: -1, time: 0, viewH: 914, camDistToSun: 1,
    gridOpacity: 0, warpOpacity: 0, tileOpacity: 0, tileProgress: 0, swarmAlpha: 0,
    reveal: 0, asteroidOpacity: 0, contextVisible: false, nebulaeOpacity: 0,
    filterArtefacts: 0, filterKnown: 0, filterTierA: 0, filterTierAUnknown: 0,
    filterDeep: 0, filterExo: 0, filterHighlights: 0, raysAlpha: 0
  };
  let orbitHintTimer = 0;
  let hoveredIdx = -1;
  let selectedIdx = -1;

  // Cached real-lightcurve dip/peak clusters so every 3D hypothesis stays locked to measured Gaia DR4 epochs.
  const dipCache = new Map();

  function applyMapFilter(key) {
    const legacy = ['all1915', 'shortlist575', 'clean410', 'uncat1281', 'shortlist575', 'showcase50', 'known633'];
    const k = typeof key === 'number' ? (legacy[key] || 'default426') : String(key || 'default426');
    mapFilter = FILTER_BY_KEY.has(k) ? k : 'default426';
    const fObj = FILTER_BY_KEY.get(mapFilter);
    cosmic.setWalkableFilter?.(fObj ? fObj.pred : null);
    stage.request(2);
    return mapFilter;
  }
  applyMapFilter(mapFilter);

  function getEffectiveCase(cs) {
    if (!cs) return null;
    if (!activeCaseModelOverride) return cs;
    return { ...cs, stageType: activeCaseModelOverride, _isHypothesisOverride: true };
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

  function interpBand(tArr, vArr, gArr, tCur, isColor) {
    if (!Array.isArray(vArr) || vArr.length !== tArr.length) return 1.0;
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
  function getDipCenters(caseObj, real) {
    if (dipCache.has(caseObj.id)) return dipCache.get(caseObj.id);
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
        const g = real.flux_g[i];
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
    dipCache.set(caseObj.id, centers);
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
    const phase = tCur <= d.t
      ? clamp(0.5 - (d.t - tCur) / (2 * halfLeft), 0, 0.5)
      : clamp(0.5 + (tCur - d.t) / (2 * halfRight), 0.5, 1);
    return { phase, unwrapped: phase, eventIdx: k };
  }

  // Maps periodic orbital models (eclipsing-binary / known-period exoplanet) onto real (t - t0) / period_d
  // when calm (>= MIN_TRUE_ORBIT_SEC per orbit), or onto a fixed phase-folded cadence (FOLD_ORBIT_SEC) to prevent aliasing.
  function computePeriodicPhase(caseObj, tCur, dips, spanRef, opts = {}) {
    const per = Number(caseObj.period_d);
    const hasPer = Number.isFinite(per) && per > 0;
    const t0 = dips?.[0]?.t ?? (Number.isFinite(caseObj.eventCenterDay) ? caseObj.eventCenterDay : 2667);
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
    const g = interpBand(real.t_day, real.flux_g, null, tCur, false);
    const bp = interpBand(real.t_day, real.flux_bp, real.flux_g, tCur, true);
    const rp = interpBand(real.t_day, real.flux_rp, real.flux_g, tCur, true);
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
    if (st === 'plateau-eclipse') {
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
      const dips = getDipCenters(caseObj, real);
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
      const dips = getDipCenters(caseObj, real);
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

  // Interactive orbit state (high-oblique ESA-style view shifted slightly right so the full disc clears the left dock)
  const mapOrbit = {
    aimX: -0.10, aimY: 0.0, aimZ: 0.02,
    tAimX: -0.10, tAimY: 0.0, tAimZ: 0.02,
    dist: 1.82, tDist: 1.82,
    az: 0.30, tAz: 0.30,
    el: 1.02, tEl: 1.02
  };
  const caseOrbit = { yaw: 0, pitch: 0, zoom: 1, tYaw: 0, tPitch: 0, tZoom: 1 };
  const filmLook = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 };

  // Intentional scroll-in / fly-in transitions between 3D Star Map and clickable stars
  let reenterCooldown = 0; // global grace period after exiting any star (prevents snagging neighbours while backing out)
  let lastExitedId = null;
  let lastWheelDir = 0; // -1 = zooming in, +1 = zooming out
  let lastWheelInTime = -99; // simTime of most recent active zoom-in tick
  let zoomTargetEntry = null;
  let caseSubText = '';
  let caseSubCueId = null;
  let caseSubStart = 0;
  let enteringStar = false;
  let transitionVeil = 0;
  let morphVeil = 0;
  const _projNdc = new T.Vector3();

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
  // Shared cosmic-scale grade for Act 7, Star Map and Free Flight (Cosmos) so no mode inherits a stale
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

  // Smooth exponential warp-flight transition to any highlight star
  let warp = null;
  // Smooth in-domain glide for Solar System Free Flight planet/moon jumps + locked orbit-focus
  let freeGlide = null;
  let freeFollow = null; // { key, lastPos: Vector3 }
  let solarFocus = null; // { key, az, el, dist, tAz, tEl, tDist, worldR, minDist, maxDist, isMoving }
  const _gQuatA = new T.Quaternion();
  const _gQuatB = new T.Quaternion();
  const _gQuatCur = new T.Quaternion();
  const _gMat = new T.Matrix4();

  // Free-flight state (supports 'cosmic', 'solar', 'earthGaia' domains)
  let freeDomain = 'cosmic';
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
  const keys = { f: 0, b: 0, l: 0, r: 0, u: 0, d: 0, boost: 0 };
  const _fwd = new T.Vector3(), _right = new T.Vector3(), _up = new T.Vector3(0, 1, 0), _move = new T.Vector3(), _tmp = new T.Vector3();
  const _row = new Float64Array(10);
  const _aim = new T.Vector3(), _dir = new T.Vector3();

  // Telemetry speed tracking (in km)
  let prevGalX = 0, prevGalY = 0, prevGalZ = 0, hasPrevGal = false;
  let lastSpeedKmS = 0;

  // Current 64-bit galactic camera position (for pin projection & picking)
  let curCamX = 0, curCamY = 0, curCamZ = 1;

  const _idQuat = new T.Quaternion();
  const _skyBlendQuat = new T.Quaternion();
  function mountScene(key, sceneObj, { veil: mountVeil = 1.0 } = {}) {
    if (!sceneObj || activeSceneKey === key) return;
    if (activeSceneKey !== null && mountVeil > 0.001) {
      transitionVeil = Math.max(transitionVeil, mountVeil);
      hud.setWarpVeil(transitionVeil);
    }
    activeSceneKey = key;
    if (key === 'cosmic') cosmic.resetGalaxyReadings();
    stage.scene = sceneObj;
    sky.setDefaultFrame((key === 'solar' || key === 'earthGaia') ? GAL_TO_ECLIPTIC_QUAT : null);
    sceneObj.add(sky.root);
    lens.cut();
    glare.cut();
    stage.announceCut?.(8);
  }

  function findAct(t) {
    for (let i = narration.acts.length - 1; i >= 0; i--) {
      if (t >= narration.acts[i].start) return { act: narration.acts[i], index: i };
    }
    return { act: narration.acts[0], index: 0 };
  }

  function findCue(t) {
    for (const c of getActiveCues()) {
      if (t >= c.start && t <= c.end) return c;
    }
    return null;
  }

  function findNextCue(t, cur) {
    const cues = getActiveCues();
    if (cur) {
      const i = cues.indexOf(cur);
      return i >= 0 && i + 1 < cues.length ? cues[i + 1] : null;
    }
    for (const c of cues) {
      if (c.start > t) return c;
    }
    return null;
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

  function getActivePickList() {
    if (cosmic.walkableEntries?.length) return cosmic.walkableEntries;
    return cosmic.catalog?.pickableIndices || cosmic.catalog?.highlightIndices || [];
  }

  function getHighlightEntry(id) {
    const cs = getCaseById(id);
    if (!cs) return null;
    if (cs.isContext) return { index: -1, caseObj: cs, x: cs.x, y: cs.y, z: cs.z, isContext: true };
    const list = getActivePickList();
    return list.find(h => h.caseObj.id === cs.id || (cs.source_id && h.caseObj.source_id === cs.source_id)) || null;
  }

  function setMode(next, opts = {}) {
    const seamless = !!opts?.seamless;
    const showTutorial = !!opts?.showTutorial;
    const changed = mode !== next;
    warp = null;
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
      hud.setMode('film');
      if (time >= duration - 0.1) time = 0;
      hasPrevGal = false;
    } else if (next === 'map') {
      mode = 'map';
      isPaused = true;
      caseFromFilm = false;
      activeCaseObj = null;
      hud.hideCase();
      caseSubText = ''; caseSubCueId = null;
      hud.setCaseSubtitle('');
      hud.setMode('map');
      audio.stopVoice();
      hasPrevGal = false;
      lastFilmAct5Key = null;
      applyMapFilter(mapFilter);
      void ensureFullLightcurves?.();
      void ensureZtfLightcurves?.();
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
      if (activeSceneKey === 'solar' && solar) freeDomain = 'solar';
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
        applyMapFilter(mapFilter);
        void ensureFullLightcurves?.();
        void ensureZtfLightcurves?.();
      }
      hud.showExploreIntro?.({ force: showTutorial });
    }
    stage.continuous = true;
    stage.request(2);
  }

  function isEnterableUnderFilter(entry) {
    if (!entry || !entry.caseObj) return false;
    const c = entry.caseObj;
    if (c.isHome) return true;
    if (c.isContext) return contextVisible && c.kind !== 'galaxy' && c.kind !== 'nebula';
    const fObj = FILTER_BY_KEY.get(mapFilter);
    return fObj ? !!fObj.pred(c) : true;
  }

  function findNearbyEnterableStar(maxAimDist = 0.036, maxCamDist = 0.056) {
    let best = null;
    let bestScore = Infinity;
    const check = (entry) => {
      if (!isEnterableUnderFilter(entry)) return;
      const dAim = Math.hypot(entry.x - mapOrbit.aimX, entry.y - mapOrbit.aimY, entry.z - mapOrbit.aimZ);
      const dCam = Math.hypot(entry.x - curCamX, entry.y - curCamY, entry.z - curCamZ);
      if (dAim <= maxAimDist && dCam <= maxCamDist) {
        const sc = dAim * 0.7 + dCam * 0.3;
        if (sc < bestScore) { bestScore = sc; best = { entry, dAim, dCam }; }
      }
    };
    const list = getActivePickList();
    for (let i = 0; i < list.length; i++) check(list[i]);
    check({ index: -2, caseObj: SUN_LANDMARK, x: SUN_LANDMARK.x, y: SUN_LANDMARK.y, z: SUN_LANDMARK.z });
    if (contextVisible) {
      for (let i = 0; i < ESA_CONTEXT.length; i++) {
        const lm = ESA_CONTEXT[i];
        if (lm.kind !== 'galaxy' && lm.kind !== 'nebula') check({ index: -1, caseObj: lm, x: lm.x, y: lm.y, z: lm.z });
      }
    }
    return best;
  }

  function capturePreCaseReturn() {
    if (mode === 'free') {
      preCaseReturn = {
        mode: 'free',
        freeDomain,
        freePos: freePos.clone(),
        freeEuler: freeEuler.clone(),
        freeMul
      };
    } else if (mode === 'map') {
      preCaseReturn = {
        mode: 'map',
        mapOrbit: {
          aimX: mapOrbit.tAimX, aimY: mapOrbit.tAimY, aimZ: mapOrbit.tAimZ,
          dist: mapOrbit.tDist, az: mapOrbit.tAz, el: mapOrbit.tEl
        }
      };
    }
  }

  function exitCaseToMap(fromCase = activeCaseObj, targetDist = null, { flyPast = false } = {}) {
    const cs = fromCase;
    const h = cs ? getHighlightEntry(cs.id) : null;
    const ret = preCaseReturn;
    preCaseReturn = null;
    caseFlyPastTimer = 0;

    if (ret?.mode === 'free') {
      setMode('free');
      freeDomain = ret.freeDomain || 'cosmic';
      freePos.copy(ret.freePos);
      freeEuler.copy(ret.freeEuler);
      freeMul = clamp(ret.freeMul || 1.0, 0.25, 4.0);
      freeVel.set(0, 0, 0);
      resetFreeSpeed(false);
      hud.setFreeDomain?.(freeDomain === 'cosmic' ? 'cosmic' : 'solar');
      // Ensure user exits clear of the 0.024 proximity dive sphere (either slightly behind or past the star).
      if (h) {
        _fwd.set(0, 0, -1).applyEuler(freeEuler).normalize();
        const d = Math.hypot(freePos.x - h.x, freePos.y - h.y, freePos.z - h.z);
        if (flyPast) {
          freePos.set(h.x, h.y, h.z).addScaledVector(_fwd, 0.056);
        } else if (d < 0.052) {
          freePos.set(h.x, h.y, h.z).addScaledVector(_fwd, -0.058);
        }
      }
      camera.position.copy(freePos);
      camera.quaternion.setFromEuler(freeEuler);
      selectedIdx = h ? h.index : -1;
    } else if (ret?.mode === 'map' && ret.mapOrbit) {
      setMode('map');
      const s = ret.mapOrbit;
      const restoreDist = targetDist != null ? targetDist : Math.max(s.dist, 0.18);
      mapOrbit.aimX = mapOrbit.tAimX = s.aimX;
      mapOrbit.aimY = mapOrbit.tAimY = s.aimY;
      mapOrbit.aimZ = mapOrbit.tAimZ = s.aimZ;
      mapOrbit.az = mapOrbit.tAz = s.az;
      mapOrbit.el = mapOrbit.tEl = s.el;
      // Start slightly pulled in so the camera glides cleanly back to the exact entry vantage.
      mapOrbit.dist = Math.max(0.055, restoreDist * 0.58);
      mapOrbit.tDist = restoreDist;
      selectedIdx = h ? h.index : -1;
    } else {
      setMode('map');
      if (h) {
        mapOrbit.aimX = mapOrbit.tAimX = h.x;
        mapOrbit.aimY = mapOrbit.tAimY = h.y;
        mapOrbit.aimZ = mapOrbit.tAimZ = h.z;
        mapOrbit.dist = 0.028;
        mapOrbit.tDist = targetDist ?? 0.36;
        selectedIdx = h.index;
      }
    }
    transitionVeil = 0.86;
    reenterCooldown = 1.9;
    lastExitedId = cs?.id || null;
    lastWheelDir = 1;
    zoomTargetEntry = null;
    if (focusSfxTimer) { clearTimeout(focusSfxTimer); focusSfxTimer = null; }
    if (caseVoiceTimer) { clearTimeout(caseVoiceTimer); caseVoiceTimer = null; }
    audio.playSfx('warpOut');
  }

  let openCaseReqId = 0;
  let freeStopReqId = 0;
  async function openCaseDirect(caseObj, { fromFilm = false, arriveZoom = 1, delayFocusMs = 0, initialModel = null } = {}) {
    if (!caseObj) return;
    if (fromFilm && getGlobalStarFilter() !== 'true') {
      setGlobalStarFilter('true');
      hud.syncStarFilter?.();
    }
    const reqId = ++openCaseReqId;
    // Entering our own Sun from the Galaxy / Star Map jumps straight into Solar System Free Flight right beside the SDO/HMI Sun!
    if (caseObj.isHome && !fromFilm) {
      if (focusSfxTimer) { clearTimeout(focusSfxTimer); focusSfxTimer = null; }
      if (caseVoiceTimer) { clearTimeout(caseVoiceTimer); caseVoiceTimer = null; }
      audio.playSfx?.('focus');
      await goFreeStop('sun');
      return;
    }
    const prevId = activeCaseObj?.id;
    warp = null;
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
    const hyp = await ensureHypotheses();
    enteringStar = false;
    if (!hyp || reqId !== openCaseReqId) return;
    activeCaseObj = caseObj;
    activeCaseModelOverride = initialModel || null;
    caseFromFilm = fromFilm;
    mode = fromFilm ? 'film' : 'case';
    if (!caseObj.isContext) {
      const sid = String(caseObj.source_id || caseObj.id);
      if (!getRealLc(caseObj)) void ensureFullLightcurves?.(sid);
      if (caseObj.hasZtfOverlay) void ensureZtfLightcurves?.();
    }
    hyp.setCase(getEffectiveCase(caseObj));
    // Sample 48 phases once so DocAudio flux-threshold SFX normalize accurately per star
    {
      let fMin = 1, fMax = 1;
      for (let i = 0; i <= 48; i++) {
        const g = hyp.getFluxAt(i / 48, caseObj)?.g;
        if (Number.isFinite(g)) {
          if (g < fMin) fMin = g;
          if (g > fMax) fMax = g;
        }
      }
      activeCaseFluxRange = { min: fMin, max: fMax };
    }
    caseOrbit.yaw = caseOrbit.tYaw = 0;
    caseOrbit.pitch = caseOrbit.tPitch = 0;
    caseOrbit.zoom = arriveZoom;
    caseOrbit.tZoom = 1;
    caseAutoTrack = true;
    caseFlyPastTimer = 0;
    if (!fromFilm && (arriveZoom > 1.05 || (prevId && prevId !== caseObj.id) || activeSceneKey !== 'hypotheses')) {
      transitionVeil = Math.max(transitionVeil, 0.96);
      hud.setWarpVeil(transitionVeil);
    }
    orbitHintTimer = 0;
    const h = getHighlightEntry(caseObj.id);
    selectedIdx = h ? h.index : -1;
    const returnLabel = preCaseReturn?.mode === 'free' ? 'Free Flight' : 'Star Map';
    hud.showCase(caseObj, { fromFilm, returnLabel });
    if (initialModel) hud.setModelOverrideState?.(initialModel, { fromFilm });
    const [w0, w1] = hud.getLcWindow(caseObj);
    const real = getRealLc(caseObj);
    const landDay = getLandingDay(caseObj, real);
    casePhase = clamp((landDay - w0) / Math.max(1, w1 - w0), 0.002, 0.998);
    // Decouple interactive star playback from the documentary's pause flag so stars & morphed hypotheses
    // smoothly begin animating after a brief landing pause (instead of staying frozen when opened from Star Map).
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
    hud.setMode(fromFilm ? 'film' : 'case', { inCase: true, fromFilm, fromFree: !fromFilm && preCaseReturn?.mode === 'free' });
    hud.setHoverTip?.(null);
    if (!fromFilm) {
      const cc = narration.caseCues?.[caseObj.id];
      caseSubText = cc?.subtitle || caseObj.narration || '';
      caseSubCueId = cc?.id || null;
      caseSubStart = simTime;
      hud.setCaseSubtitle(caseSubText, 0);
      if (cc) {
        const targetId = caseObj.id;
        caseVoiceTimer = setTimeout(() => {
          caseVoiceTimer = null;
          if (mode === 'case' && activeCaseObj?.id === targetId) audio.playCueVoice(cc, 0, 'case');
        }, 420);
      }
      if (delayFocusMs > 0) {
        const targetId = caseObj.id;
        focusSfxTimer = setTimeout(() => {
          focusSfxTimer = null;
          if (mode === 'case' && activeCaseObj?.id === targetId) audio.playSfx('focus');
        }, delayFocusMs);
      } else {
        audio.playSfx('focus');
      }
    }
  }

  const COSMIC_GAL_SET = new Set(['LMC', 'SMC', 'M31', 'M33']);
  function warpToCase(id, instant = false) {
    if (typeof id === 'string' && (id.startsWith('CL_') || id.startsWith('GIANT_POS_'))) {
      void goFreeStop(id);
      return;
    }
    const cs = getCaseById(id);
    if (!cs) return;
    hud.setHoverTip?.(null);
    if (cs.isContext && cs.kind === 'galaxy') {
      if (mode === 'free' && COSMIC_GAL_SET.has(cs.id)) {
        void goFreeStop(cs.id);
        return;
      }
      if (cs.nonClickable) return;
      if (mode !== 'map') setMode('map');
      const rGal = Math.hypot(cs.x, cs.y, cs.z);
      if (rGal > 15) {
        mapOrbit.tAimX = cs.x * 0.96; mapOrbit.tAimY = cs.y * 0.96; mapOrbit.tAimZ = cs.z * 0.96;
        mapOrbit.tDist = cs.id === 'M31' ? 12.5 : 7.5;
        mapOrbit.tAz = Math.atan2(cs.x, cs.z) + 0.34;
        mapOrbit.tEl = 0.24;
      } else {
        mapOrbit.tAimX = cs.x * 0.55; mapOrbit.tAimY = cs.y * 0.55; mapOrbit.tAimZ = cs.z * 0.55;
        mapOrbit.tDist = 4.6; mapOrbit.tAz = Math.atan2(-cs.x, -cs.z) + 0.52; mapOrbit.tEl = 0.24;
      }
      if (COSMIC_GAL_SET.has(cs.id)) hud.showSolarCard?.(cs.id, { isOrbit: false });
      return;
    }
    if (cs.nonClickable) return;
    if (cs.isContext && cs.kind === 'nebula') {
      // Smoothly glide right up to the real NASA/ESA/Hubble/JWST nebula floating in 3D space inside the Milky Way.
      if (mode !== 'map') setMode('map');
      contextVisible = true;
      hud.setContextVisibleUi?.(true);
      mapOrbit.tAimX = cs.x; mapOrbit.tAimY = cs.y; mapOrbit.tAimZ = cs.z;
      mapOrbit.tDist = cs.viewDist || 0.064;
      const sx = SOLAR_X - cs.x, sy = SOLAR_Y - cs.y, sz = SOLAR_Z - cs.z;
      const sd = Math.max(1e-4, Math.hypot(sx, sy, sz));
      mapOrbit.tAz = Math.atan2(sx, sz) + (cs.azOff || 0);
      mapOrbit.tEl = clamp(
        Number.isFinite(cs.elOff) ? cs.elOff : (Math.asin(clamp(sy / sd, -0.7, 0.7)) + 0.08),
        -0.55, 0.55
      );
      if (instant) {
        mapOrbit.aimX = mapOrbit.tAimX; mapOrbit.aimY = mapOrbit.tAimY; mapOrbit.aimZ = mapOrbit.tAimZ;
        mapOrbit.dist = mapOrbit.tDist; mapOrbit.az = mapOrbit.tAz; mapOrbit.el = mapOrbit.tEl;
      }
      audio.playSfx?.('focus');
      hud.showNebulaCard?.(cs);
      return;
    }
    if (instant || cs.isScaleGiants || mode === 'case' || (mode === 'free' && freeDomain !== 'cosmic')) {
      if (mode === 'map' || mode === 'free') capturePreCaseReturn();
      void openCaseDirect(cs, { fromFilm: false });
      return;
    }
    const h = getHighlightEntry(id);
    if (!h) {
      if (mode === 'map' || mode === 'free') capturePreCaseReturn();
      void openCaseDirect(cs, { fromFilm: false });
      return;
    }
    capturePreCaseReturn();
    selectedIdx = h.index;
    void (cs.isHome ? ensureSolar() : ensureHypotheses());
    const ccWarp = narration.caseCues?.[cs.id];
    if (ccWarp) audio.preloadCue(ccWarp);
    // Same cosmic scene (Star Map or Free Flight Cosmos): launch from the exact current gaze and lens,
    // without the black mode-switch veil. Any other origin keeps the covering veil.
    const fromCosmic = activeSceneKey === 'cosmic' && (mode === 'map' || (mode === 'free' && freeDomain === 'cosmic'));
    const fov0 = mode === 'free' ? 52 : mode === 'map' ? 45 : 46;
    const fromQ = fromCosmic ? camera.quaternion.clone() : null;
    if (mode !== 'map') setMode('map', { seamless: fromCosmic });
    const fromX = curCamX, fromY = curCamY, fromZ = curCamZ;
    const dx = fromX - h.x, dy = fromY - h.y, dz = fromZ - h.z;
    const d0 = Math.max(0.008, Math.hypot(dx, dy, dz));
    const dirX = dx / d0, dirY = dy / d0, dirZ = dz / d0;
    warp = {
      caseObj: cs,
      tx: h.x, ty: h.y, tz: h.z,
      dirX, dirY, dirZ,
      d0,
      d1: 0.0022,
      elapsed: 0,
      duration: 1.35,
      fromQ,
      fov0
    };
    audio.playSfx('warpIn');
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

  async function seek(t, playAfter = null) {
    const prevT = time;
    const sameFilmSpot = mode === 'film' && !activeCaseObj && Math.abs(clamp(t, 0, duration) - prevT) < 0.01;
    if (getGlobalStarFilter() !== 'true') {
      setGlobalStarFilter('true');
      hud.syncStarFilter?.();
    }
    time = clamp(t, 0, duration);
    filmTimeScaleSmooth = 1.0;
    act1SyncOffset = 0.0;
    if (!sameFilmSpot) storyAct1CamT = -1;
    solarSyncOffset = 0.0;
    openCaseReqId++;
    freeStopReqId++;
    warp = null;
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
    finalePullSec = -1;
    activeAct6Id = null;
    activeAct6Morph = null;
    activeAct6MorphInit = false;
    activeCaseModelOverride = null;
    if (playAfter === true) isPaused = false;
    else if (playAfter === false) isPaused = true;
    if (mode !== 'film') {
      mode = 'film';
      caseFromFilm = false;
      activeCaseObj = null;
      preCaseReturn = null;
      hud.hideCase();
      hud.setMode('film');
    }
    if (Math.abs(time - prevT) > 1.5) {
      transitionVeil = Math.max(transitionVeil, 0.48);
      hud.setWarpVeil(transitionVeil);
    }
    // Pre-ensure required scene if user scrubs directly there
    if (time >= 28 && time < 44 && !solar) await ensureSolar();
    else if (time >= 44 && time < 70 && !earthGaia) await ensureEarthGaia();
    else if (time >= 194 && time < 242 && !hypotheses) await ensureHypotheses();
    hasPrevGal = false;
    casePhaseSnap = true;
    if (!sameFilmSpot) {
      lensSnap = true;
      lens.cut();
      glare.cut();
      stage.announceCut?.(6);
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
    hud.showSolarCard?.(solarFocus.key, { orbitsPaused: !!solar.orbitsPaused });
  }

  async function goFreeStop(which, opts = {}) {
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
      const fm = which.slice(9);
      const res = hypotheses?.setStageFocus?.(fm);
      if (res) {
        caseOrbit.tZoom = 1.0;
        caseAutoTrack = false;
        hud.setAlphaCenFocus?.(res);
      }
      return;
    }
    const reqId = ++freeStopReqId;
    const wasFreeSolar = mode === 'free' && freeDomain === 'solar' && !!solar;
    const wasFreeEarthGaia = mode === 'free' && freeDomain === 'earthGaia' && !!earthGaia;
    const wasFreeCosmic = mode === 'free' && freeDomain === 'cosmic' && activeSceneKey === 'cosmic';
    const isCosmicCard = typeof which === 'string' && (which.startsWith('CL_') || which.startsWith('GIANT_POS_') || COSMIC_GAL_SET.has(which));
    const cosmicStops = new Set(['observable', 'web', 'virgo', 'local_group', 'lmc', 'galaxy', 'sun_gal']);
    const isCosmic = cosmicStops.has(which) || isCosmicCard;
    const isEarthGaia = which === 'earth' || which === 'gaia';
    const isSolarStop = !isCosmic && !isEarthGaia;
    const isSolarOverview = which === 'solar' || which === 'overview';

    // Re-clicking the body you are already orbiting stays right at your chosen angle/zoom (no pull-back!).
    if (isSolarStop && !isSolarOverview && wasFreeSolar && activeSceneKey === 'solar' && solarFocus && solarFocus.key === which && !opts.recenter && !freeGlide) {
      hud.setActiveFreeStop?.(which);
      hud.showSolarCard?.(which, { orbitsPaused: !!solar.orbitsPaused });
      return;
    }

    if (mode !== 'free') setMode('free');
    preCaseReturn = null;
    freeVel.set(0, 0, 0);
    resetFreeSpeed(true);
    freeGlide = null;
    clearSolarFocus({ hideCard: (!isSolarStop || isSolarOverview) && !isCosmicCard });
    hud.setFreeDomain?.(isCosmic ? 'cosmic' : 'solar');
    if (!isCosmicCard) hud.setActiveFreeStop?.(which);

    const setPose = (px, py, pz, tx, ty, tz) => {
      freePos.set(px, py, pz);
      camera.position.copy(freePos);
      camera.lookAt(tx, ty, tz);
      freeEuler.setFromQuaternion(camera.quaternion, 'YXZ');
      freeEuler.z = 0;
    };

    if (isSolarStop) {
      await ensureSolar();
      if (reqId !== freeStopReqId) return;
      freeDomain = 'solar';
      const view = solar?.getBodyView?.(which) || { pos: [196, 128, 255], target: [0, -2, 130] };
      const focusKey = isSolarOverview ? null : which;
      if (focusKey) hud.showSolarCard?.(focusKey, { orbitsPaused: !!solar.orbitsPaused });
      if (wasFreeSolar && activeSceneKey === 'solar') {
        // Silky in-domain camera glide between Solar System planets & moons (no black cut!)
        _gQuatA.setFromEuler(freeEuler);
        _tmp.set(view.pos[0], view.pos[1], view.pos[2]);
        _aim.set(view.target[0], view.target[1], view.target[2]);
        _gMat.lookAt(_tmp, _aim, _up);
        _gQuatB.setFromRotationMatrix(_gMat);
        const travelDist = freePos.distanceTo(_tmp);
        freeGlide = {
          elapsed: 0,
          duration: clamp(0.75 + Math.log10(1 + travelDist / 12) * 0.34, 0.75, 1.75),
          fromPos: freePos.clone(),
          toPos: _tmp.clone(),
          fromQ: _gQuatA.clone(),
          toQ: _gQuatB.clone(),
          trackKey: view.isMoon ? which : null,
          focusOnArrive: focusKey
        };
      } else {
        transitionVeil = Math.max(transitionVeil, 0.96);
        hud.setWarpVeil(transitionVeil);
        setPose(view.pos[0], view.pos[1], view.pos[2], view.target[0], view.target[1], view.target[2]);
        if (focusKey) enterSolarFocusFromPose(focusKey);
      }
      return;
    }

    if (!(isEarthGaia && wasFreeEarthGaia && activeSceneKey === 'earthGaia') && !(isCosmic && wasFreeCosmic)) {
      transitionVeil = Math.max(transitionVeil, 0.96);
      hud.setWarpVeil(transitionVeil);
    }
    const moveCosmic = (px, py, pz, tx, ty, tz) => {
      freeDomain = 'cosmic';
      if (wasFreeCosmic) {
        _gQuatA.setFromEuler(freeEuler);
        _tmp.set(px, py, pz);
        _aim.set(tx, ty, tz);
        _gMat.lookAt(_tmp, _aim, _up);
        _gQuatB.setFromRotationMatrix(_gMat);
        const travel = freePos.distanceTo(_tmp);
        freeGlide = {
          elapsed: 0,
          duration: clamp(0.95 + Math.log10(1 + travel * 0.45) * 0.62, 0.95, 2.35),
          fromPos: freePos.clone(),
          toPos: _tmp.clone(),
          fromQ: _gQuatA.clone(),
          toQ: _gQuatB.clone(),
          trackKey: null
        };
      } else {
        setPose(px, py, pz, tx, ty, tz);
      }
    };
    if (isCosmicCard) {
      if (which.startsWith('GIANT_POS_')) {
        const gm = cosmic?.getGiantLandmark?.(which);
        if (gm) {
          const viewD = gm.viewD || (gm.domain === 'cosmic' ? 56 : 0.14);
          const alreadyNear = wasFreeCosmic && freePos.distanceTo(_tmp.set(gm.x, gm.y, gm.z)) < viewD * 1.35;
          if (!alreadyNear) {
            if (gm.domain === 'cosmic') {
              const dx = -gm.x, dy = -gm.y + 12, dz = -gm.z + 18;
              const dl = Math.max(1e-3, Math.hypot(dx, dy, dz));
              moveCosmic(gm.x + (dx / dl) * viewD, gm.y + (dy / dl) * viewD, gm.z + (dz / dl) * viewD, gm.x, gm.y, gm.z);
            } else {
              moveCosmic(gm.x + viewD * 0.55, gm.y + viewD * 0.58, gm.z + viewD * 0.78, gm.x, gm.y, gm.z);
            }
          }
        }
      } else if (which.startsWith('CL_')) {
        const lm = cosmic?.getCosmicLandmark?.(which);
        if (lm) {
          if (which === 'CL_LOCAL_GRP') {
            const alreadyNear = wasFreeCosmic && freePos.distanceTo(_tmp.set(12.5, -9.3, 20.2)) < 68;
            if (!alreadyNear) moveCosmic(-24, 18, 56, 12.5, -9.3, 20.2);
          } else {
            const viewD = Math.max(42, (lm.rad || 22) * 2.55);
            const alreadyNear = wasFreeCosmic && freePos.distanceTo(_tmp.set(lm.x, lm.y, lm.z)) < viewD * 1.35;
            if (!alreadyNear) {
              const dx = -lm.x, dy = -lm.y + 12, dz = -lm.z + 18;
              const dl = Math.max(1e-3, Math.hypot(dx, dy, dz));
              moveCosmic(lm.x + (dx / dl) * viewD, lm.y + (dy / dl) * viewD, lm.z + (dz / dl) * viewD, lm.x, lm.y, lm.z);
            }
          }
        }
      } else if (which === 'LMC') {
        moveCosmic(-2.55, -3.20, -4.75, -0.10, -1.70, -1.95);
      } else if (which === 'SMC') {
        const cs = getCaseById('SMC');
        if (cs) moveCosmic(cs.x + 1.8, cs.y + 1.1, cs.z - 2.6, cs.x, cs.y, cs.z);
      } else if (which === 'M31') {
        moveCosmic(12, -10, 56, 24.984, -18.677, 40.420);
      } else if (which === 'M33') {
        const cs = getCaseById('M33');
        if (cs) moveCosmic(cs.x - 6, cs.y + 4, cs.z + 10, cs.x, cs.y, cs.z);
      }
      hud.showSolarCard?.(which, { isOrbit: false });
      return;
    }
    if (which === 'observable') {
      // Frame the entire ~93 Gly Planck CMB sphere cleanly between top ribbon and 3-tier bottom bar
      moveCosmic(910, 485, 1265, 0, 0, 0);
    } else if (which === 'web') {
      moveCosmic(130, 88, 145, -8, 6, -12);
    } else if (which === 'virgo') {
      moveCosmic(24, 76, 18, -3.8, 57.8, -15.6);
    } else if (which === 'local_group') {
      // Frame both the Milky Way (left) and Andromeda M31 + M33 (right) together across the Local Group (~2.54 Mly)
      moveCosmic(-16, 12, 48, 12, -11, 20);
    } else if (which === 'lmc') {
      // Frame LMC near Gaia face-on (left), SMC (lower center), and warped Milky Way (upper center-right, zero overlap!)
      moveCosmic(-2.55, -3.20, -4.75, -0.10, -1.70, -1.95);
    } else if (which === 'galaxy') {
      moveCosmic(0.62, 1.18, 1.48, 0.0, 0.0, 0.0);
    } else if (which === 'sun_gal') {
      moveCosmic(SOLAR_X + 0.14, SOLAR_Y + 0.16, SOLAR_Z + 0.24, SOLAR_X, SOLAR_Y, SOLAR_Z);
    } else if (which === 'earth' || which === 'gaia') {
      await ensureEarthGaia();
      if (reqId !== freeStopReqId) return;
      freeDomain = 'earthGaia';
      const gp = earthGaia?.gaiaGroup?.position || new T.Vector3(4.6, 0.95, 9.4);
      const tgt = which === 'earth'
        ? { p: [0.28, 0.04, 2.18], t: [0.20, -0.02, 0] }
        : { p: [gp.x - 1.05, gp.y + 0.50, gp.z + 1.25], t: [gp.x, gp.y, gp.z] };
      if (wasFreeEarthGaia && activeSceneKey === 'earthGaia') {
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
          trackKey: null
        };
      } else {
        setPose(tgt.p[0], tgt.p[1], tgt.p[2], tgt.t[0], tgt.t[1], tgt.t[2]);
      }
      hud.showSolarCard?.(which, { orbitsPaused: !!solar?.orbitsPaused, isOrbit: false });
    }
  }

  function setMapCamera(which) {
    warp = null;
    if (which === 'overview') {
      mapOrbit.tAimX = -0.10; mapOrbit.tAimY = 0; mapOrbit.tAimZ = 0.02;
      mapOrbit.tDist = 1.82; mapOrbit.tAz = 0.30; mapOrbit.tEl = 1.02;
    } else if (which === 'top') {
      mapOrbit.tAimX = -0.16; mapOrbit.tAimY = 0; mapOrbit.tAimZ = 0.0;
      mapOrbit.tDist = 2.05; mapOrbit.tAz = 0.0; mapOrbit.tEl = 1.48;
    } else if (which === 'edge') {
      mapOrbit.tAimX = 0.0; mapOrbit.tAimY = 0; mapOrbit.tAimZ = 0.28;
      mapOrbit.tDist = 2.66; mapOrbit.tAz = 1.54; mapOrbit.tEl = 0.09;
    } else if (which === 'sun') {
      mapOrbit.tAimX = SOLAR_X; mapOrbit.tAimY = SOLAR_Y; mapOrbit.tAimZ = SOLAR_Z;
      mapOrbit.tDist = 0.34; mapOrbit.tAz = 0.44; mapOrbit.tEl = 0.88;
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
  const FINALE_PULL_DUR = 3.2;
  let finalePullSec = -1;
  const freeCosmicWebGain = (r) => lerp(0.88, 1.4, smooth(6, 18, r)) * smooth(0.28, 1.15, r);
  let activeAct6Id = null;
  let activeAct6Morph = null;
  let activeAct6MorphInit = false;

  // Keep the staggered warm-up independent of drawing. Touch devices can wait
  // at the opening screen without a running frame loop or a desktop preload.
  function streamScenes(elapsed) {
    if (elapsed > 0.30 && !solarPromise) void ensureSolar();
    if (!earthGaiaPromise && (solarWarmed || elapsed > 6.5 || (mode === 'film' && time > 22))) void ensureEarthGaia();
    if (!hypPromise && earthGaiaWarmed && ((isPaused && elapsed > 12) || mode !== 'film' || time > 108)) void ensureHypotheses();
  }
  const atStartGate = () => mode === 'film' && isPaused && time === 0 && document.body.classList.contains('has-gate');
  let gateTimer = 0;
  let gateEpoch = 0;
  function warmAtRest() {
    gateTimer = 0;
    if (stage.disposed || document.hidden || !atStartGate()) return;
    streamScenes((performance.now() - gateEpoch) / 1000);
    if ((!solarPromise && solarFails < MAX_SCENE_FAILS) ||
        (!earthGaiaPromise && earthGaiaFails < MAX_SCENE_FAILS) ||
        (!hypPromise && hypFails < MAX_SCENE_FAILS && earthGaiaFails < MAX_SCENE_FAILS)) {
      gateTimer = setTimeout(warmAtRest, 250);
    }
  }

  function run(dt) {
    const sec = Math.min(0.05, Math.max(0.001, dt));
    simTime += sec;
    stage.time = simTime;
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

    // Strictly sequential background streaming: Solar (load+warm) -> Earth/Gaia (load+warm) ->
    // Hypotheses (ONLY after Act 2 finishes, or while idle on Start Gate > 12 s) so heavy builds
    // never pile up or steal frames during the Solar System / Earth flythrough.
    streamScenes(simTime);
    if (hypRestWaiting && hypRestWarm && !hypRestBlockedByFilm() && activeSceneKey !== 'hypotheses') {
      hypRestWaiting = false;
      hypRestWarm();
    }
    if (!lcPreloaded && hypotheses && (prewarmer.state?.done || hypSerialWarmed) && mode === 'film' && time > 145) {
      lcPreloaded = true;
      void ensureFullLightcurves?.();
      void ensureZtfLightcurves?.();
    }

    let speedKmS = 0;
    let distKm = 0;
    let distLabel = 'DISTANCE';
    let starLabel = 'GAIA DR4';
    let pinsVisible = false;
    let earthPinsFade = 0;
    let warpLegendVisible = false;
    let tributeCardActive = false;
    let actIndex = 0;
    let currentCue = null;

    if (mode === 'film') {
      if (!isPaused) {
        const preCue = findCue(time);
        const vScale = audio.getFilmTimeScale(preCue, time, sec);
        // Smoothly damp pacing shifts (e.g. 1.0x -> 0.54x at c02_02 over Europe) so the camera never lurches;
        // still allow instant 0.0 hold at the very end of a cue slot so narration never overlaps.
        if (vScale < 0.01) filmTimeScaleSmooth = 0;
        else filmTimeScaleSmooth = damp(filmTimeScaleSmooth, vScale, 4.5, sec);
        let nextTime = Math.min(duration, time + sec * rate * filmTimeScaleSmooth);
        if (preCue && vScale < 0.01 && nextTime > preCue.end - 0.06) {
          nextTime = Math.max(time, preCue.end - 0.06);
        }
        // Never skip past the Solar System entry (28 s) or Europe/Gaia handoff (44 s) while a scene is still loading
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
            finalePullSec = Math.min(FINALE_PULL_DUR, finalePullSec + sec);
            time = duration;
          } else {
            // Seamless handoff into Free Flight at the exact pull-out pose (no flash, with mini-tutorial)
            finalePullSec = -1;
            setMode('free', { seamless: true, showTutorial: true });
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
        if (isStoryAct1 && time <= 11.85) {
          if (time < 2.5) {
            // 2.5 s quiet contemplation before s01_01_story begins: C1-smooth drift from stillness outside the CMB sphere.
            const u0 = clamp(time / 2.5, 0, 1);
            storyAct1CamT = 0.10 * u0 * u0;
            tCam = storyAct1CamT;
            act1SyncOffset = tCam - time;
          } else {
            const hasLiveS01 = audio.voiceKind === 'film' && audio.activeCueId === 's01_01' && vEl1 && !vEl1.paused && !vEl1.ended && vEl1.readyState >= 2;
            const expectVoiceS01 = audio.enabled && audio.voiceEnabled && !audio.missing?.has?.('s01_01_story.mp3');
            const s01T = hasLiveS01
              ? clamp(audio.voiceClock?.(sec) ?? vEl1.currentTime, 0, 47.20)
              : (expectVoiceS01 && !isPaused && time < 3.6 ? 0 : clamp(((time - 2.5) / 9.3) * 47.20, 0, 47.20));
            const desiredT = mapSpeechToTrack(S01_01_MAP, s01T);
            // Damp camera track time directly (not offset from `time`) so filmTimeScaleSmooth lag cannot shove the camera forward.
            storyAct1CamT = (storyAct1CamT < 0 || isPaused) ? desiredT : damp(storyAct1CamT, desiredT, 6.0, sec);
            tCam = clamp(storyAct1CamT, 0, 28);
            act1SyncOffset = tCam - time;
            // Colossal ghostly outer galaxy web outside R_CMB: gently pulls the camera wider (d ~ 1150 -> 1880)
            // so the observable bubble sits alone inside a dense endless web on "Vastly more may lie beyond that edge",
            // then dissolves back to pure black on "yet without light arriving, it remains impossible to see or measure."
            if (s01T >= 19.2 && s01T <= 28.6) {
              beyondPull = smooth(19.4, 22.8, s01T) * (1 - smooth(25.0, 28.4, s01T));
              beyondWave = smooth(19.8, 22.8, s01T);
              beyondGain = smooth(19.8, 21.6, s01T) * (1 - smooth(24.8, 27.6, s01T)) * 1.65;
            }
          }
        } else {
          storyAct1CamT = -1;
          targetAct1Off = (!isStoryAct1 && audio.voiceKind === 'film' && audio.activeCueId === 'c01_01' && currentCue && vEl1 && !vEl1.paused && !vEl1.ended && vEl1.readyState >= 2)
            ? clamp(mapSpeechToTrack(C01_01_MAP, audio.voiceClock?.(sec) ?? vEl1.currentTime) - time, -2.5, 2.5)
            : 0.0;
          act1SyncOffset = isPaused ? targetAct1Off : damp(act1SyncOffset, targetAct1Off, 4.2, sec);
          tCam = clamp(time + act1SyncOffset, 0, 28);
        }
        const { cx, cy, cz, d } = sampleOrbitTrack(act1Track, tCam, filmLook.yaw, filmLook.pitch, lerp(1.0, 1.28, beyondPull));
        const diveU = smooth(25.2, 28.0, tCam);
        curCamX = cx; curCamY = cy; curCamZ = cz;
        camera.far = Math.max(8400, d * 5.2);
        const deepGain = 1.65 * (1 - smooth(10.8, 16.5, tCam));
        const galOp = smooth(6.2, 9.8, tCam) * (1 - smooth(24.5, 28.0, tCam));
        const lgOp = smooth(6.4, 9.4, tCam) * smooth(1.6, 3.4, d) * (1 - smooth(24.5, 28.0, tCam));
        // Highlight Gaia's S-shaped Milky Way warp right as c01_02 says "One warped spiral is our Milky Way".
        const act1Warp = smooth(13.0, 14.6, tCam) * (1 - smooth(18.8, 20.6, tCam)) * 0.52;
        warpLegendVisible = act1Warp > 0.35;
        const act1Neb = smooth(19.0, 22.0, tCam) * (1 - smooth(25.2, 27.6, tCam)) * 0.55;
        cosmic.update({ camX: cx, camY: cy, camZ: cz, time: simTime, camera, dimensions, deepFieldGain: deepGain, galaxyOp: galOp, localGroupOp: lgOp, nebulaeOp: act1Neb, beyondGain, beyondWave });
        cosmic.setState({ reveal: 0, walkableOpacity: 0, swarmAlpha: 0, tileOpacity: 0, gridOpacity: 0, warpOpacity: act1Warp, time: simTime, viewH: dimensions.y, asteroidOpacity: 0, raysAlpha: 0, contextVisible: false, giantsVisible: false, nebulaeOpacity: act1Neb });
        // Smoothly tilt the 8K Milky Way backdrop toward the ecliptic plane so entering the Solar System is continuous.
        _skyBlendQuat.copy(_idQuat).slerp(GAL_TO_ECLIPTIC_QUAT, diveU);
        sky.set(0.76 * smooth(21.5, 27.2, time), 0, diveU > 0.001 ? _skyBlendQuat : null);
        lens.bloom = 0.28 - 0.06 * smooth(10, 18, time);
        lens.exposure = 1.04 - 0.08 * smooth(8, 16, time);
        lens.sharpness = 0.22;
        lens.uniforms.knee.value = 0.52;
        lens.grade.set(1.02, 1.06, 0, 0.09);
        // Clean deep-obsidian dissolve inside the quiet pause after "...one grows dark" (26.8 s), zero yellow spotlight blob
        addVeil(smooth(27.25, 28.0, time) * 0.90, 'dark');
        const cDist = formatCosmicDistance(d, cx, cy, cz);
        distKm = cDist.compressed ? cDist.text : d * GALAXY_RADIUS_LY * KM_PER_LY;
        distLabel = time < 20 ? 'TO MILKY WAY' : 'TO SUN';
        starLabel = d > 560 ? 'OBSERVABLE' : d > 110 ? 'COSMIC WEB' : d > 58 ? 'VIRGO' : d > 12 ? 'LOCAL GROUP' : 'MILKY WAY';
        if (hasPrevGal && !isPaused) {
          speedKmS = Math.hypot(cx - prevGalX, cy - prevGalY, cz - prevGalZ) * GALAXY_RADIUS_LY * KM_PER_LY / sec;
        }
        prevGalX = cx; prevGalY = cy; prevGalZ = cz; hasPrevGal = true;
      } else if (time < 44) {
        // ACT 2A: Outer-to-inner Solar System fly-through locked tightly to live c02_01.mp3 speech timing
        hasPrevGal = false;
        act1SyncOffset = 0;
        const vEl = audio.voiceEl;
        const targetOff = (audio.voiceKind === 'film' && audio.activeCueId === 'c02_01' && currentCue && vEl && !vEl.paused && !vEl.ended && vEl.readyState >= 2)
          ? clamp((currentCue.start + (audio.voiceClock?.(sec) ?? vEl.currentTime)) - time, -1.2, 1.2)
          : 0.0;
        solarSyncOffset = damp(solarSyncOffset, targetOff, 8.0, sec);
        const u = clamp((time + solarSyncOffset - 28) / 16, 0, 1);
        lastSolarU = u;
        let wpIdx = 0;
        if (solar) {
          mountScene('solar', solar.scene, { veil: 0 });
          const ctx = { camera, lens, glare, sky, dimensions, galToEcliptic: GAL_TO_ECLIPTIC_QUAT, portrait: 0, lights: null, free: false, paused: isPaused };
          const info = solar.update(u, simTime, ctx);
          lights = ctx.lights;
          const nearEarth = u > 0.76;
          distKm = nearEarth ? (info?.distToEarthKm ?? 1e6) : (info?.distToSunKm ?? 1e9);
          speedKmS = isPaused ? 0 : (info?.speedHintKmS ?? 4.5e5);
          distLabel = nearEarth ? 'TO EARTH' : 'FROM SUN';
          starLabel = info?.waypointLabel || 'SOLAR';
          wpIdx = info?.waypointIdx ?? 0;
        } else if (!solarPromise) {
          void ensureSolar();
        }
        if (time >= 28.4 && time <= 43.4) infographic = { key: 'solar', u, waypoint: wpIdx };
        addVeil((1 - smooth(28.0, 28.75, time)) * 0.90, 'dark');
        addVeil(smooth(43.65, 44.0, time) * 0.30, 'atmo');
      } else if (time < 70) {
        // ACT 2B: Cloudless sunlit Europe ESA Tribute -> Moon -> ESA Gaia at L2
        hasPrevGal = false;
        solarSyncOffset = 0;
        const u = (time - 44) / 26;
        if (earthGaia) {
          mountScene('earthGaia', earthGaia.scene, { veil: 0 });
          const ctx = { camera, lens, glare, sky, portrait: 0, lights: null, free: false, renderer };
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
        addVeil(smooth(69.35, 70.0, time) * 0.90, 'dark');
      } else if (time < 194) {
        // ACTS 3, 4, 5: The Machine -> The Sieve -> Going Deeper
        mountScene('cosmic', cosmic.scene, { veil: 0 });
        addVeil((1 - smooth(70.0, 70.65, time)) * 0.90, 'dark');
        const isStory = docEdition === 'story';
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
        cosmic.update({ camX: cx, camY: cy, camZ: cz, time: simTime, camera, dimensions, deepFieldGain: 0, galaxyOp: galOp, galaxyVolume: galVol, galaxyStarGain: galStars, localGroupOp: 0, nebulaeOp: 0 });
        sky.set(0.62 * (1 - smooth(70.5, 76, time)) + 0.04);

        const camDistToSun = Math.hypot(cx - SOLAR_X, cy - SOLAR_Y, cz - SOLAR_Z);
        const state = _actState;
        state.mapMode = -1; state.selectedIdx = -1; state.hoveredIdx = -1;
        state.time = simTime; state.viewH = dimensions.y; state.camDistToSun = camDistToSun;
        state.gridOpacity = smooth(74, 80, time) * lerp(0.75, 0.55, inSieve);
        state.walkableOpacity = 0; state.walkableSizeScale = 1.0;
        state.warpOpacity = 0; state.tileOpacity = 0; state.tileProgress = 0;
        state.swarmAlpha = 0; state.reveal = 0; state.asteroidOpacity = 0;
        state.contextVisible = false; state.giantsVisible = false; state.nebulaeOpacity = 0;
        state.filterArtefacts = 0; state.filterKnown = 0; state.filterTierA = 0;
        state.filterTierAUnknown = 0; state.filterDeep = 0; state.filterExo = 0;
        state.filterHighlights = 0; state.raysAlpha = 0;
        state.docReopen = 0; state.docDim = 0;
        state.bucketFocus = [0, 0, 0];
        state.scanWave = [-10, 0];
        if (time < 108) {
          // Act 3: The Machine (70..108) - edition-aware cues for Story vs Deep Dive voiceover
          const u = (time - 70) / 38;
          if (isStory) {
            // Aligned to measured ElevenLabs alignment timestamps: s03_01 (0.01..0.17), s03_02 (0.18..0.52), s03_03 (0.53..0.99)
            state.tileOpacity = smooth(0.29, 0.34, u) * (1 - smooth(0.88, 0.96, u)) * 0.52;
            state.tileProgress = clamp((u - 0.32) / 0.52, 0, 1);
            state.swarmAlpha = smooth(0.54, 0.60, u) * (1 - smooth(0.91, 0.98, u));
            state.reveal = smooth(0.92, 0.98, u);
            starLabel = u < 0.09 ? '~2.0B' : u < 0.29 ? '100s TB' : u < 0.33 ? '7.075 TB' : u < 0.54 ? '1,788 TILES' : u < 0.67 ? '20 SHARDS' : u < 0.95 ? '~67M' : '46,337';
          } else {
            // c03_01 (0..0.23) -> c03_02 (0.24..0.47) 20 shards + 1,788 -> c03_03 (0.48..0.70) 41,722 -> c03_04 (0.71..1.0) 46,337
            state.tileOpacity = smooth(0.14, 0.26, u) * (1 - smooth(0.72, 0.92, u)) * 0.52;
            state.tileProgress = clamp((u - 0.22) / 0.36, 0, 1);
            state.swarmAlpha = smooth(0.22, 0.32, u) * (1 - smooth(0.68, 0.86, u));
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
        veil = Math.max(veil, (1 - smooth(70.05, 71.7, time)) + smooth(192.3, 193.9, time));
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
          const tSweep = Number.isFinite(slot.tStart) && Number.isFinite(slot.tEnd)
            ? lerp(slot.tStart, slot.tEnd, u)
            : lerp(w0, w1, lerp(0.10, 0.88, u));
          const effSpan = (Number.isFinite(slot.tStart) && Number.isFinite(slot.tEnd))
            ? Math.max(10, slot.tEnd - slot.tStart)
            : Math.max(1, w1 - w0);
          const filmDps = effSpan / Math.max(1, slot.end - slot.start);
          if (!isPaused) caseFoldPhase += sec / FOLD_ORBIT_SEC;
          const ph = clamp((tSweep - w0) / Math.max(1, w1 - w0), 0.002, 0.998);
          casePhase = ph;
          const ev = sampleRealEvent(activeCaseObj, ph, w0, w1, { fromFilm: true, sweepSpan: effSpan, daysPerSec: filmDps });
          const sm = smoothCaseEvent(ev, sec, false);
          orbitHintTimer = Math.max(0, orbitHintTimer - sec);
          hypotheses.update(sm.stagePhase, simTime, {
            camera, dimensions, lens, sky,
            orbitYaw: caseOrbit.yaw, orbitPitch: caseOrbit.pitch, orbitZoom: caseOrbit.zoom,
            orbitHint: (orbitHintTimer > 0 || caseScrubbing) ? 1 : 0,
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
          d = lerp(d0, 3.35, pe);
          const az = lerp(az0, az0 - 0.04, pe);
          const el = lerp(el0, 0.33, pe);
          const ay = lerp(ay0, ay0 - 0.14, pe);
          cx = ax0 + Math.sin(az) * Math.cos(el) * d;
          cy = ay + Math.sin(el) * d;
          cz = azz0 + Math.cos(az) * Math.cos(el) * d;
          camera.position.set(cx, cy, cz);
          camera.lookAt(_aim.set(ax0, ay, azz0));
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
          swarmAlpha: pe * 0.16 * smooth(3.6, 0.9, camDistToSun),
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
      hud.updateTimeline({ time, paused: isPaused, act, cue: currentCue, cueProgress, infographic, edition: docEdition });
    } else if (mode === 'map') {
      // Interactive 3D Star Map + smooth exponential warp flight
      mountScene('cosmic', cosmic.scene);
      actIndex = 6;
      if (warp) {
        warp.elapsed += sec;
        const w = clamp(warp.elapsed / warp.duration, 0, 1);
        const eased = w < 0.5 ? 4 * w * w * w : 1 - Math.pow(-2 * w + 2, 3) / 2;
        const d = Math.pow(warp.d0, 1 - eased) * Math.pow(warp.d1, eased);
        curCamX = warp.tx + warp.dirX * d;
        curCamY = warp.ty + warp.dirY * d;
        curCamZ = warp.tz + warp.dirZ * d;
        camera.position.set(curCamX, curCamY, curCamZ);
        camera.lookAt(warp.tx, warp.ty, warp.tz);
        // Swing the gaze onto the target over the first third (no instant orientation snap at launch),
        // and ease the lens from the departing mode's FOV into the warp breathing curve.
        if (warp.fromQ) {
          const turn = smooth(0.0, 0.36, w);
          if (turn < 1) {
            _gQuatCur.copy(camera.quaternion);
            camera.quaternion.copy(warp.fromQ).slerp(_gQuatCur, turn);
          }
        }
        camera.fov = lerp(warp.fov0 ?? 46, 46, smooth(0.0, 0.30, w)) + Math.sin(w * Math.PI) * 18;
        camera.near = clamp(d * 0.005, 0.000002, 0.02);
        camera.far = 540;
        veil = smooth(0.68, 0.98, w);
        distKm = d * GALAXY_RADIUS_LY * KM_PER_LY;
        distLabel = `TO ${warp.caseObj.shortId || warp.caseObj.id}`;
        if (hasPrevGal) {
          speedKmS = Math.hypot(curCamX - prevGalX, curCamY - prevGalY, curCamZ - prevGalZ) * GALAXY_RADIUS_LY * KM_PER_LY / sec;
        }
        prevGalX = curCamX; prevGalY = curCamY; prevGalZ = curCamZ; hasPrevGal = true;
        if (w >= 1) {
          const targetCase = warp.caseObj;
          warp = null;
          void openCaseDirect(targetCase, { fromFilm: false });
        }
      } else {
        const k = 9.0;
        mapOrbit.aimX = damp(mapOrbit.aimX, mapOrbit.tAimX, k, sec);
        mapOrbit.aimY = damp(mapOrbit.aimY, mapOrbit.tAimY, k, sec);
        mapOrbit.aimZ = damp(mapOrbit.aimZ, mapOrbit.tAimZ, k, sec);
        mapOrbit.dist = Math.exp(damp(Math.log(mapOrbit.dist), Math.log(mapOrbit.tDist), k, sec));
        mapOrbit.az = damp(mapOrbit.az, mapOrbit.tAz, k, sec);
        mapOrbit.el = damp(mapOrbit.el, mapOrbit.tEl, k, sec);
        const dx = Math.sin(mapOrbit.az) * Math.cos(mapOrbit.el);
        const dy = Math.sin(mapOrbit.el);
        const dz = Math.cos(mapOrbit.az) * Math.cos(mapOrbit.el);
        curCamX = mapOrbit.aimX + dx * mapOrbit.dist;
        curCamY = mapOrbit.aimY + dy * mapOrbit.dist;
        curCamZ = mapOrbit.aimZ + dz * mapOrbit.dist;
        camera.position.set(curCamX, curCamY, curCamZ);
        camera.lookAt(mapOrbit.aimX, mapOrbit.aimY, mapOrbit.aimZ);
        camera.fov = 45;
        camera.near = clamp(mapOrbit.dist * 0.006, 0.000002, 0.04);
        camera.far = Math.max(540, mapOrbit.dist * 4);

        // Intentional proximity dive: only while actively scrolling in (<0.30 s) on an explicitly focused,
        // on-screen star after the global exit cooldown has elapsed (never while zooming out or off-screen).
        if (reenterCooldown <= 0 && lastWheelDir < 0 && (simTime - lastWheelInTime) < 0.30 && !enteringStar && mapOrbit.dist < 0.06 && zoomTargetEntry && isEnterableUnderFilter(zoomTargetEntry)) {
          const isFocused = hoveredIdx === zoomTargetEntry.index || selectedIdx === zoomTargetEntry.index;
          if (isFocused) {
            const dAim = Math.hypot(zoomTargetEntry.x - mapOrbit.aimX, zoomTargetEntry.y - mapOrbit.aimY, zoomTargetEntry.z - mapOrbit.aimZ);
            const dCam = Math.hypot(zoomTargetEntry.x - curCamX, zoomTargetEntry.y - curCamY, zoomTargetEntry.z - curCamZ);
            camera.updateMatrixWorld();
            _projNdc.set(zoomTargetEntry.x, zoomTargetEntry.y, zoomTargetEntry.z).project(camera);
            const inView = _projNdc.z >= -1 && _projNdc.z <= 1 && Math.abs(_projNdc.x) <= 0.72 && Math.abs(_projNdc.y) <= 0.72;
            if (inView && dAim < 0.018 && dCam < 0.045) {
              if (dCam < 0.04) void ensureHypotheses();
              const pull = smooth(0.036, 0.012, dCam);
              addVeil(pull * 0.85, 'dark');
              camera.fov = 45 + pull * 14;
              if (dCam < 0.012) {
                const target = zoomTargetEntry.caseObj;
                zoomTargetEntry = null;
                lastWheelDir = 0;
                lastWheelInTime = -99;
                capturePreCaseReturn();
                audio.playSfx('warpIn');
                void openCaseDirect(target, { fromFilm: false, arriveZoom: 2.05, delayFocusMs: 1150 });
              }
            }
          }
        }
        distKm = mapOrbit.dist * GALAXY_RADIUS_LY * KM_PER_LY;
        distLabel = 'VIEW DIST';
        if (hasPrevGal) {
          speedKmS = Math.hypot(curCamX - prevGalX, curCamY - prevGalY, curCamZ - prevGalZ) * GALAXY_RADIUS_LY * KM_PER_LY / sec;
        }
        prevGalX = curCamX; prevGalY = curCamY; prevGalZ = curCamZ; hasPrevGal = true;
      }
      const mapCamDistToSun = Math.hypot(curCamX - SOLAR_X, curCamY - SOLAR_Y, curCamZ - SOLAR_Z);
      const mapWarpAuto = smooth(0.32, 0.14, Math.abs(mapOrbit.el)) * smooth(6.5, 2.8, mapOrbit.dist) * smooth(0.42, 1.30, mapOrbit.dist);
      const mapWarpOp = mapWarpMode === 'on' ? 0.92 * smooth(8.5, 3.2, mapOrbit.dist) : mapWarpMode === 'off' ? 0 : mapWarpAuto * 0.88;
      warpLegendVisible = mapWarpOp > 0.30;
      hud.setWarpToggleState?.(mapWarpMode === 'on' || (mapWarpMode === 'auto' && mapWarpAuto > 0.35));
      const mapCamLen = Math.hypot(curCamX, curCamY, curCamZ);
      cosmic.update({
        camX: curCamX, camY: curCamY, camZ: curCamZ, time: simTime, camera, dimensions,
        deepFieldGain: lerp(0.58, 1.25, smooth(6, 22, mapCamLen)) * smooth(0.42, 1.35, mapOrbit.dist),
        galaxyOp: 0.86, galaxyVolume: 0.96, galaxyStarGain: 0.95,
        localGroupOp: Math.max(smooth(2.2, 4.4, mapOrbit.dist), smooth(2.0, 3.1, mapCamLen)),
        nebulaeOp: contextVisible ? 0.98 : 0.42
      });
      cosmic.setState({
        mapMode: 0, reveal: 1, walkableOpacity: 1.0,
        gridOpacity: 0.58, warpOpacity: mapWarpOp, tileOpacity: 0,
        swarmAlpha: 0.20 * smooth(3.6, 0.9, mapCamDistToSun),
        asteroidOpacity: 0,
        raysAlpha: 0,
        contextVisible,
        giantsVisible: contextVisible,
        nebulaeOpacity: contextVisible ? 0.98 : 0.42,
        selectedIdx, hoveredIdx,
        time: simTime,
        viewH: dimensions.y,
        camDistToSun: mapCamDistToSun
      });
      sky.set(0.05 * (1 - smooth(1.2, 3.0, mapOrbit.dist)));
      applyCosmicGrade(0.16, 0.94, 0.24);
      const fObj = FILTER_BY_KEY.get(mapFilter);
      starLabel = fObj ? fObj.short : String(cosmic.visibleWalkableCount || allStars.length);
      pinsVisible = !warp;
    } else if (mode === 'case') {
      // Dedicated 3D Hypothesis Stage inspection
      actIndex = 5;
      if (hypotheses && activeCaseObj) {
        mountScene('hypotheses', hypotheses.scene);
        const [w0, w1] = hud.getLcWindow(activeCaseObj);
        const winSpan = Math.max(1, w1 - w0);
        const playRate = getCasePlayRate(hud.isLcZoomed);
        const daysPerSec = winSpan * playRate;
        if (casePhasePlaying) {
          if (casePauseHold > 0) {
            casePauseHold = Math.max(0, casePauseHold - sec);
          } else {
            caseFoldPhase += sec / FOLD_ORBIT_SEC;
            const nextPhase = casePhase + sec * playRate;
            if (nextPhase >= 1) {
              casePhase = nextPhase - 1;
              casePauseHold = 0.45;
              caseLoopWrapped = true;
            } else {
              casePhase = nextPhase;
            }
          }
        }
        // Keyboard flight in case mode: A/D orbit, S pulls back out, W dives in (hold past 0.58 to fly past star).
        const keyIn = keys.f - keys.b;
        const keySide = keys.r - keys.l;
        if (keySide !== 0) {
          caseAutoTrack = false;
          hud.setPhaseTrackState?.(false);
          caseOrbit.tYaw += keySide * sec * 1.15;
        }
        if (keyIn !== 0) {
          caseAutoTrack = false;
          hud.setPhaseTrackState?.(false);
          caseOrbit.tZoom = clamp(caseOrbit.tZoom * Math.exp(-keyIn * sec * 1.45), 0.48, 3.6);
          if (keyIn < 0) lastWheelDir = 1;
        }
        orbitHintTimer = Math.max(0, orbitHintTimer - sec);
        const ev = sampleRealEvent(activeCaseObj, casePhase, w0, w1, { fromFilm: false, sweepSpan: winSpan, daysPerSec, scrubbing: caseScrubbing });
        const sm = smoothCaseEvent(ev, sec, caseScrubbing);
        // Auto-align 3D camera smoothly to the recorded event when playing & tracking is enabled.
        if (casePhasePlaying && caseAutoTrack && !dragging && !caseScrubbing) {
          const st = activeCaseModelOverride || activeCaseObj.stageType || '';
          const fluxG = sm.realFlux?.g ?? 1.0;
          const depthRef = Math.max(0.04, Math.abs(activeCaseObj.g_depth || 0.12));
          const rawEvMag = clamp(Math.abs(1 - fluxG) / depthRef, 0, 1.1);
          caseEvMagSmooth = sm.snapped ? rawEvMag : damp(caseEvMagSmooth, rawEvMag, 3.2, sec);
          const evMag = caseEvMagSmooth;
          const isBurst = st === 'brightening' || st === 'brightening-outburst' || st === 'be-star-envelope' || st === 'known-emission-star' || st === 'flare-star';
          const isOccult = OBSERVATIONAL_DIP_STAGES.has(st) || st === 'eclipsing-binary' || st === 'known-eclipsing-binary' || st === 'exoplanet-transit' || st === 'known-planet-candidate' || st === 'dust-disk' || st === 'dust-cloud' || st === 'plateau-eclipse' || st === 'white-dwarf-debris' || st === 'ringed-companion';
          // Decouple camera sway from stagePhase (52 s serene breath) and hold steady along Gaia's line of sight during a dip.
          const goalYaw = isOccult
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
          } else if (vp) {
            hud.setCaseSubtitle(caseSubText, vp.p);
          } else {
            const estDur = Math.max(4.5, caseSubText.length / 15.5);
            const p = (simTime - caseSubStart) / estDur;
            if (p >= 1.08) { caseSubText = ''; hud.setCaseSubtitle(''); }
            else hud.setCaseSubtitle(caseSubText, clamp(p, 0, 0.999));
          }
        }
        hypotheses.update(sm.stagePhase, simTime, {
          camera, dimensions, lens, sky,
          orbitYaw: caseOrbit.yaw, orbitPitch: caseOrbit.pitch, orbitZoom: caseOrbit.zoom,
          orbitHint: (orbitHintTimer > 0 || caseScrubbing) ? 1 : 0,
          realFlux: sm.realFlux,
          precessOff: ev.precessOff,
          isArc: ev.isArc
        });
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
        distKm = activeCaseObj.distLabel;
        distLabel = 'DISTANCE';
        starLabel = activeCaseObj.shortId || activeCaseObj.id;
        speedKmS = 0;

        // Seamless scroll-out or S pull-back, returning to exact pre-entry Milky Way pose.
        if (!caseFromFilm && caseOrbit.tZoom > 1.85 && caseOrbit.zoom > 1.92) {
          const outF = smooth(1.95, 2.75, caseOrbit.zoom);
          veil = Math.max(veil, outF * 0.88);
          camera.fov = (camera.fov || 42) + outF * 12;
          if (caseOrbit.zoom >= 2.68 && (lastWheelDir > 0 || keys.b)) {
            exitCaseToMap(activeCaseObj);
          }
        }
        // Holding W straight past the star cleanly exits right back out into the Milky Way.
        if (!caseFromFilm && keys.f && caseOrbit.zoom <= 0.58) {
          caseFlyPastTimer += sec;
          const passF = smooth(0.10, 0.62, caseFlyPastTimer);
          veil = Math.max(veil, passF * 0.92);
          camera.fov = (camera.fov || 42) + passF * 16;
          if (caseFlyPastTimer >= 0.62) {
            exitCaseToMap(activeCaseObj, null, { flyPast: true });
          }
        } else {
          caseFlyPastTimer = Math.max(0, caseFlyPastTimer - sec * 3.0);
        }
      }
    } else if (mode === 'free') {
      // Scale-aware exponential Free Flight across any domain
      actIndex = 6;
      let base = 0.2, near = 0.001, far = 1400;
      let bodies = [];
      let kmPerUnit = GALAXY_RADIUS_LY * KM_PER_LY;
      if (freeDomain === 'solar' && solar) {
        mountScene('solar', solar.scene);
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
        mountScene('earthGaia', earthGaia.scene);
        const ctx = { camera, lens, glare, sky, portrait, lights: null, free: true, renderer };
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
        mountScene('cosmic', cosmic.scene);
        const dSun = Math.hypot(freePos.x - SOLAR_X, freePos.y - SOLAR_Y, freePos.z - SOLAR_Z);
        let dMin = Math.min(freePos.length(), dSun);
        // Slow down naturally near major outer landmarks (Andromeda, M33, LMC/SMC, Virgo, nebulae, BHs)
        const dVirgo = Math.max(8.0, Math.hypot(freePos.x + 3.8, freePos.y - 57.8, freePos.z + 15.6));
        dMin = Math.min(dMin, dVirgo);
        for (let i = 0; i < ESA_CONTEXT.length; i++) {
          const lm = ESA_CONTEXT[i];
          if (lm.x == null) continue;
          const floor = lm.kind === 'galaxy' ? 1.6 : 0.025;
          const dl = Math.max(floor, Math.hypot(freePos.x - lm.x, freePos.y - lm.y, freePos.z - lm.z));
          if (dl < dMin) dMin = dl;
        }
        base = clamp(dMin * 0.40, 0.012, 720);
        near = clamp(dMin * 0.006, 0.000002, 0.15);
        far = Math.max(2800, freePos.length() * 4.5 + 1200);
        const cDist = formatCosmicDistance(dSun, freePos.x, freePos.y, freePos.z);
        distLabel = cDist.compressed ? 'TO MILKY WAY' : 'FROM SUN';
        distKm = cDist.compressed ? cDist.text : dSun * kmPerUnit;
        starLabel = dSun > 560 ? 'OBSERVABLE' : dSun > 110 ? 'COSMIC WEB' : (!cDist.nearLocalSpiral && dSun > 62) ? 'VIRGO / LOCAL' : dSun > 12 ? 'LOCAL GROUP' : '46,337';
      }

      const hasMoveKey = !!(keys.f || keys.b || keys.l || keys.r || keys.u || keys.d);
      const wasGliding = !!freeGlide;
      _prevFreePos.copy(freePos);
      if (hasMoveKey) {
        if (freeGlide) {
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
          }
        }
        freeGlide.elapsed += sec;
        const u = clamp(freeGlide.elapsed / freeGlide.duration, 0, 1);
        const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        freePos.lerpVectors(freeGlide.fromPos, freeGlide.toPos, e);
        _gQuatCur.copy(freeGlide.fromQ).slerp(freeGlide.toQ, e);
        freeEuler.setFromQuaternion(_gQuatCur, 'YXZ');
        freeEuler.z = 0;
        freeVel.set(0, 0, 0);
        freeHoldSec = 0; freeBaseSmooth = -1;
        camera.quaternion.setFromEuler(freeEuler);
        if (u >= 1) {
          const arriveKey = freeGlide.focusOnArrive || null;
          freeGlide = null;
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
        // Adaptive WASD speed: gentle micro-nudge on a quick tap (0.32x), smooth cruise ramp when held (~1.9 s),
        // fast deceleration when approaching an object (9.5), crisp braking on release, and smooth 3x Shift boost.
        if (hasMoveKey) freeHoldSec = Math.min(2.6, freeHoldSec + sec);
        else freeHoldSec = Math.max(0, freeHoldSec - sec * 6.0);
        const holdRamp = lerp(0.32, 1.0, smooth(0.0, 1.9, freeHoldSec));
        freeBoostSmooth = damp(freeBoostSmooth, keys.boost ? 3.0 : 1.0, keys.boost ? 4.2 : 8.0, sec);
        freeBaseSmooth = freeBaseSmooth < 0
          ? base
          : damp(freeBaseSmooth, base, base < freeBaseSmooth ? 9.5 : 3.2, sec);
        const spd = freeBaseSmooth * holdRamp * freeMul * freeBoostSmooth;
        camera.quaternion.setFromEuler(freeEuler);
        _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
        _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _move.set(0, 0, 0)
          .addScaledVector(_fwd, keys.f - keys.b)
          .addScaledVector(_right, keys.r - keys.l)
          .addScaledVector(_up, keys.u - keys.d);
        if (_move.lengthSq() > 1e-6) _move.normalize().multiplyScalar(spd);
        freeVel.lerp(_move, 1 - Math.exp(-sec * (hasMoveKey ? 5.2 : 9.5)));
        freePos.addScaledVector(freeVel, sec);
      }
      for (const b of bodies) {
        _tmp.subVectors(freePos, b.c);
        const d = _tmp.length();
        if (d < b.r && d > 1e-6) freePos.copy(b.c).addScaledVector(_tmp, b.r / d);
      }
      camera.position.copy(freePos);
      camera.fov = 52;
      camera.near = near;
      camera.far = far;
      _freeStepDir.subVectors(freePos, _prevFreePos);
      const stepUnits = _freeStepDir.length();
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
        const dg = freeCosmicWebGain(freePos.length());
        const freeDistToSun = Math.hypot(curCamX - SOLAR_X, curCamY - SOLAR_Y, curCamZ - SOLAR_Z);
        cosmic.update({
          camX: curCamX, camY: curCamY, camZ: curCamZ, time: simTime, camera, dimensions,
          deepFieldGain: dg, galaxyOp: 0.96, galaxyVolume: 1.0, galaxyStarGain: 1.0,
          localGroupOp: smooth(0.95, 2.15, freePos.length()) * 0.98,
          nebulaeOp: 0.78
        });
        cosmic.setState({
          mapMode: 0, reveal: 1, walkableOpacity: 1.0,
          gridOpacity: 0.24 * (1 - smooth(2.0, 4.6, freePos.length())), warpOpacity: 0, tileOpacity: 0,
          swarmAlpha: 0.16 * smooth(3.6, 0.9, freeDistToSun),
          asteroidOpacity: 0,
          raysAlpha: 0,
          contextVisible: contextVisible && freePos.length() < 4.5,
          giantsVisible: true,
          nebulaeOpacity: 0.78,
          realGalaxiesVisible,
          camDistToSun: freeDistToSun
        });
        // Fade the inside-out Milky Way skybox smoothly to 0 once leaving our galaxy into the Cosmic Web
        sky.set(0.24 * (1 - smooth(1.15, 2.85, freePos.length())));
        applyCosmicGrade(0.18, 0.96);
        pinsVisible = true;

        // Intentional Free-Flight dive: ONLY while actively flying forward (never backward/coasting/strafing),
        // with the star dead-ahead inside a tight ~10 deg cone (dot > 0.985) and after global exit cooldown.
        _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const movingForward = keys.f > 0 && keys.b === 0 && freeVel.dot(_fwd) > 0.001;
        if (reenterCooldown <= 0 && !enteringStar && movingForward && freePos.length() < 2.2) {
          let nearBest = null, nearD = 0.008;
          const checkFree = (entry) => {
            if (!isEnterableUnderFilter(entry)) return;
            const dx = entry.x - curCamX, dy = entry.y - curCamY, dz = entry.z - curCamZ;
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
      }
    }

    settleLens(sec);
    camera.fov = fitVerticalFov(camera.fov, camera.aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.update(camera);

    // Update projected 3D star pins (CSS pixel coordinates)
    if (pinsVisible) {
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      const isFreeCosmic = mode === 'free' && freeDomain === 'cosmic';
      const camR = Math.hypot(curCamX, curCamY, curCamZ);
      const proj = (!isFreeCosmic || camR < 4.5)
        ? cosmic.projectHighlights(camera, cw, ch, curCamX, curCamY, curCamZ)
        : [];
      const sunP = (!isFreeCosmic || camR < 4.5)
        ? cosmic.projectSun(camera, cw, ch, curCamX, curCamY, curCamZ)
        : null;
      const showGalPins = mode === 'map' && !contextVisible && (mapOrbit.dist > 3.2 || camR > 2.6);
      let ctxP = [];
      if (contextVisible && mode === 'map') {
        const baseCtx = cosmic.projectContext(camera, cw, ch, curCamX, curCamY, curCamZ, { includeGalaxies: mapOrbit.dist > 2.4 || camR > 2.6 });
        const gP = cosmic.projectGiantLandmarks(camera, cw, ch, curCamX, curCamY, curCamZ, { maxDomain: 'mw' });
        ctxP = gP.length ? [...baseCtx, ...gP] : baseCtx;
      } else if (showGalPins) {
        const baseCtx = cosmic.projectContext(camera, cw, ch, curCamX, curCamY, curCamZ, { galaxiesOnly: true });
        const gP = cosmic.projectGiantLandmarks(camera, cw, ch, curCamX, curCamY, curCamZ, { maxDomain: 'mw' });
        ctxP = gP.length ? [...baseCtx, ...gP] : baseCtx;
      } else if (isFreeCosmic) {
        const rawCtx = (camR < 120)
          ? cosmic.projectContext(camera, cw, ch, curCamX, curCamY, curCamZ, { includeGalaxies: camR >= 0.7 })
          : [];
        const filteredCtx = rawCtx.filter(p => {
          const lm = p.lm;
          if (!lm) return false;
          if (lm.kind === 'galaxy') {
            if (camR >= 16 && camR < 120) return lm.id === 'M31';
            return camR >= 0.7 && camR < 16 && (lm.id === 'LMC' || lm.id === 'SMC');
          }
          return contextVisible && camR < 4.5;
        });
        const clP = camR >= 12
          ? cosmic.projectCosmicLandmarks(camera, cw, ch, curCamX, curCamY, curCamZ)
          : [];
        const gP = cosmic.projectGiantLandmarks(camera, cw, ch, curCamX, curCamY, curCamZ, { maxDomain: 'all' });
        ctxP = (filteredCtx.length || clP.length || gP.length) ? [...filteredCtx, ...clP, ...gP] : [];
      }
      hud.updatePins(proj, sunP, { visible: true, activeId: activeCaseObj?.id, mode, contextPins: ctxP, mapDist: mode === 'free' ? Math.min(2.0, camR * 1.15) : mapOrbit.dist });
    } else {
      hud.updatePins([], null, { visible: false });
    }
    if (earthPinsFade > 0.02 && activeSceneKey === 'earthGaia' && earthGaia?.projectEuropePins) {
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      const ePins = earthGaia.projectEuropePins(camera, cw, ch);
      hud.updateEarthPins?.(ePins, earthPinsFade, { hasCard: tributeCardActive });
    } else {
      hud.updateEarthPins?.([], 0);
    }

    if (mode === 'free' && freeDomain === 'solar' && activeSceneKey === 'solar' && solar?.projectLabels) {
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      hud.updateSolarPins?.(solar.projectLabels(camera, cw, ch, { showAllMissions: !!hud.showAllMissions, focusKey: solarFocus?.key || freeGlide?.focusOnArrive || null }), { visible: true });
      hud.updateGiantsRuler?.(null);
    } else if ((mode === 'case' || (mode === 'film' && caseFromFilm)) && (activeCaseObj?.isAlphaCen || activeCaseObj?.isScaleGiants) && hypotheses?.projectLabels) {
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      hud.updateSolarPins?.(hypotheses.projectLabels(camera, cw, ch), { visible: true, force: true });
      hud.updateGiantsRuler?.(activeCaseObj?.isScaleGiants ? (hypotheses.getRulerState?.(camera, cw, ch) || null) : null);
    } else {
      hud.updateSolarPins?.([], { visible: false });
      hud.updateGiantsRuler?.(null);
    }
    if (mode === 'film' && time < 26.5) {
      const d = Math.hypot(curCamX, curCamY, curCamZ);
      const label = d > 560 ? { scale: 'OBSERVABLE UNIVERSE', note: 'Oldest light (~93B ly across) · ESA Planck 2018 CMB · compressed scale' }
        : d > 280 ? { scale: 'EARLY UNIVERSE & CMB', note: '~2 to 46.5 Gly comoving · entering the cosmic web · compressed scale' }
        : d > 110 ? { scale: 'COSMIC WEB', note: 'Illustrative filaments & voids · ~150 to 500 Mly scale' }
        : d > 58 ? { scale: 'VIRGO & LANIAKEA', note: 'Toward Virgo (~54 Mly, real direction) · illustrative galaxy swarms' }
        : d > 10 ? { scale: 'LOCAL GROUP', note: 'Andromeda (M31), Triangulum (M33) & Milky Way · ~2.5 Mly' }
        : d > 3.2 ? { scale: 'MAGELLANIC NEIGHBOURS', note: 'Large (~163 kly) & Small (~200 kly) Magellanic Clouds · Milky Way satellites' }
        : d > 1.2 ? { scale: 'MILKY WAY', note: 'Our warped spiral galaxy · ~100 kly across' }
        : { scale: 'ORION SPUR', note: 'Approaching our Solar System · 26.5 kly from centre' };
      hud.setScaleRibbon?.(label);
    } else if (mode === 'free' && freeDomain === 'cosmic') {
      const d = Math.hypot(curCamX, curCamY, curCamZ);
      const rgInfo = cosmic.realGalaxiesInfo;
      const rgCounts = rgInfo?.count ? `${fmtInt(rgInfo.count)} galaxies/QSOs + ${fmtInt(rgInfo.clusters || 0)} MCXC clusters` : '2MRS / 6dFGS / CF4 / SDSS / MCXC';
      const rgMode = realGalaxiesVisible
        ? `Pure measured catalog (${rgCounts}; illustrative web hidden)`
        : (rgInfo?.count ? `Real ${rgCounts} + soft illustrative background` : 'Illustrative filaments & voids');
      const dM31r = Math.hypot(curCamX - 24.984, curCamY + 18.677, curCamZ - 40.420);
      const dM33r = Math.hypot(curCamX - 32.699, curCamY + 28.390, curCamZ - 33.768);
      const inLocalGroup = Math.min(dM31r, dM33r + 4) < 20;
      const label = d > 560 ? { scale: 'OBSERVABLE UNIVERSE', note: `Oldest light (~93B ly across) · ESA Planck 2018 CMB · ${rgMode}` }
        : d > 320 ? { scale: 'EARLY UNIVERSE & CMB', note: `~2 to 46.5 Gly comoving · compressed scale · ${rgMode}` }
        : d > 235 ? { scale: 'DEEP COSMIC WEB', note: `~0.6 to 2 Gly · compressed scale · ${rgMode}` }
        : d > 110 ? { scale: 'COSMIC WEB', note: `~150 to 500 Mly · compressed scale · ${rgMode}` }
        : (!inLocalGroup && d > 60) ? { scale: 'VIRGO & LANIAKEA', note: `Toward Virgo (~54 Mly, real direction) · ${rgMode}` }
        : d > 10 ? { scale: 'LOCAL GROUP', note: `Andromeda (M31) · Triangulum (M33) · Milky Way · ~2.54 Mly (1:1 scale)` }
        : d > 2.2 ? { scale: 'MAGELLANIC NEIGHBOURS', note: `Large (~163 kly) & Small (~200 kly) Magellanic Clouds · Milky Way satellites` }
        : null;
      hud.setScaleRibbon?.(label);
    } else {
      hud.setScaleRibbon?.(null);
    }
    if (mode === 'free' && freeDomain === 'cosmic' && activeSceneKey === 'cosmic' && freePos.length() > 3.5 && cosmic.projectMilkyWayBeacon) {
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      const padBottom = realGalaxiesVisible ? (cw <= 640 ? 196 : 162) : (cw <= 640 ? 140 : 120);
      const beacon = cosmic.projectMilkyWayBeacon(camera, cw, ch, curCamX, curCamY, curCamZ, padBottom);
      beacon.distText = formatCosmicDistance(beacon.distUnits || 0, curCamX, curCamY, curCamZ).text;
      hud.updateMwBeacon?.(beacon);
    } else {
      hud.updateMwBeacon?.(null);
    }
    hud.setWarpLegendVisible?.(warpLegendVisible);

    hud.setWarpVeil(veil, veilTint);
    hud.updateTelemetry({ speedKmS: (mode === 'film' && isPaused) ? 0 : speedKmS, distKm, distLabel, starLabel, snap: mode === 'film' && isPaused });
    lastSpeedKmS = speedKmS;
    const speedNorm = clamp(Math.log10(1 + speedKmS) / 18, 0, 1);
    const nextCue = mode === 'film' ? findNextCue(time, currentCue) : null;
    const caseFlux = (mode === 'case' && activeCaseObj && hypotheses)
      ? hypotheses.getFluxAt(casePhase, activeCaseObj)?.g ?? null
      : null;
    const inStarPreview = mode === 'film' && caseFromFilm && !!activeCaseObj;
    cadenceKey = `${mode}|${activeSceneKey}|${mode === 'film' ? (currentCue?.id ?? '') : ''}`;
    audio.update({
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
      caseFromFilm: inStarPreview
    });

    // Stash per-frame lights for before-render pass
    frameLights = lights;
    // At time zero the opening view is static. Stage still redraws on resize,
    // context restoration and explicit requests. Paused scenes later in the film
    // retain their motion, including clouds, star fields and instrument sweeps.
    stage.continuous = !atStartGate();
    if (!stage.continuous && !gateTimer) {
      gateEpoch = performance.now() - simTime * 1000;
      warmAtRest();
    }
  }

  let frameLights = null;
  const emptyLights = [];
  // Cadence governor, level 2 of the smoothness governor (level 1 is the galaxy volume governor in
  // scene-cosmic.js). When the GPU cannot hold 60 fps even with the lighter galaxy target (Firefox on an
  // R9 200 class GPU during the galaxy flights: 25-40 fps), film frames alternate irregularly between
  // 17, 33, 50 and 67 ms. A steady 30 fps cadence (two refreshes per frame) looks much smoother than
  // that judder, so the film switches to it while the overload lasts. It returns to 60 fps when the
  // GPU timer shows headroom or, without a timer, at the next scene or mode change, or at a narration
  // cue change once the lock has been held for holdMs. Interactive modes always stay at display rate.
  const cadence = {
    locked: false, disabled: false, locks: 0, clock: 0, lockedAt: 0, releasedAt: -1, holdMs: 20000, key: '',
    winT: 0, winN: 0, winSlow: 0, winGpu: 0, winGpuN: 0, over: 0, calm: 0, wasAdaptive: false, keepScale: 1
  };
  let cadenceKey = '';
  const sceneOfKey = (k) => k.slice(0, k.lastIndexOf('|'));
  function setCadenceLock(on) {
    const p = stage.pacer;
    if (!p || cadence.locked === on) return;
    cadence.locked = on;
    if (on) {
      cadence.locks++;
      cadence.lockedAt = cadence.clock;
      cadence.key = cadenceKey;
      // The resolution budget targets 30 fps: a deliberate 30 fps cadence must not read as a miss.
      cadence.wasAdaptive = stage.adaptive;
      cadence.keepScale = stage.budget?.scale ?? 1;
      stage.adaptive = false;
      p.fps = 30;
      p.divisor = true;
    } else {
      p.fps = 0;
      p.divisor = false;
      cadence.releasedAt = cadence.clock;
      if (cadence.wasAdaptive && !stage.disposed) stage.quality(cadence.keepScale, true);
    }
    p.resync();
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
  let lastUseAt = 0;
  stage.use((_, dt) => {
    const nowMs = performance.now();
    const frameMs = lastUseAt > 0 ? nowMs - lastUseAt : 0;
    lastUseAt = stage.continuous ? nowMs : 0;
    // Paused-tab or background-warming frames are not representative of playback load.
    const steer = !bootWarming && !document.hidden;
    const gpuMs = steer ? (stage.stats?.lastGpu || 0) : 0;
    // Frames that reuse the galaxy march (a paused film, a still view) are cheaper than the playback they
    // would stand for, so the cadence governor skips the readings that may describe them.
    const galaxyStale = activeSceneKey === 'cosmic' && cosmic.galaxyReadingsStale;
    governCadence(steer && !galaxyStale ? frameMs : 0, gpuMs);
    if (activeSceneKey === 'cosmic') {
      // A locked 30 fps cadence says nothing about 60 fps headroom: level 1 holds its factor meanwhile.
      // While the stage resolution budget is below its maximum it reads every frame time, and reused galaxy
      // frames would read as room to grow: the galaxy is then marched every frame.
      const budget = stage.budget;
      cosmic.before(simTime, { renderer, camera, dimensions, frameMs: steer && !cadence.locked ? frameMs : 0, gpuMs,
        reuse: !(stage.adaptive && budget && budget.scale < budget.max) });
    }
    else if (activeSceneKey === 'solar' && solar) solar.before?.(mode === 'free' ? 0.45 : lastSolarU, simTime, { camera, dimensions });
    else if (activeSceneKey === 'earthGaia' && earthGaia) earthGaia.before?.(mode === 'free' ? 0.68 : clamp((time - 44) / 26, 0, 1), simTime, { camera, dimensions });
    glare.update(camera, frameLights || emptyLights, dt);
    lens.final = glare.count ? withGlare : withoutGlare;
  });

  // Boot initial frame (preload Planck 2018 CMB & 8K Milky Way cubemap so zero mid-flight upload spike hits!)
  hud.setProgress(78, 'Preparing opening scene...');
  // The main thread mostly waits here (CMB download and decode, the 8K sky up to 1.4 s): the place for
  // the audio graph's synchronous output-device query (see prepareAudioEarly in main.js).
  if (prepareAudioEarly) setTimeout(prepareAudioEarly, 0);
  await Promise.all([
    Promise.resolve(cosmic.preloadCmb?.()).then(uploadViaBitmap).catch(() => false),
    Promise.race([skyReady, new Promise(r => setTimeout(r, 1400))]),
    time >= 28 && time < 44 ? ensureSolar() : Promise.resolve(),
    time >= 44 && time < 70 ? ensureEarthGaia() : Promise.resolve(),
    time >= 194 && time < 242 ? ensureHypotheses() : Promise.resolve()
  ]);
  stage.start(run);
  // Precompile procedural HDR space PMREM and build shared 3D star convection volume once on the loading
  // screen so Act 1 never pauses compiling PMREM shaders (~280 ms) or building Voronoi 3D (~80 ms).
  try {
    sharedSpaceEnvRT = createSpaceEnv(renderer);
    if (sharedSpaceEnvRT) stage.own({ dispose() { sharedSpaceEnvRT?.dispose(); sharedSpaceEnvRT = null; } });
  } catch { sharedSpaceEnvRT = null; }
  try {
    const sharedStars = getSharedStarResources(lean);
    if (sharedStars?.field) renderer.initTexture(sharedStars.field);
    stage.own({ dispose() { sharedStars?.release?.(); } });
  } catch { /* ignore */ }
  // Pre-upload 8K cubemap & pre-allocate warped galaxy offscreen target on the loading screen (not at ft = 21.5!)
  warmSkyCubemap();
  // The 10 deep-sky nebula images (~260 KB) used to load and upload as <img> in one frame at
  // ft ~19 s (~40 ms at 1080p). Fetch them now and upload one every ~2 frames via ImageBitmap.
  try { cosmic.prefetchNebulae?.(uploadViaBitmap); } catch { /* ignore */ }
  try {
    cosmic.update({ camX: 0, camY: 2, camZ: 2, time: 0, camera, dimensions, deepFieldGain: 0, galaxyOp: 0.02, localGroupOp: 0, nebulaeOp: 0 });
    cosmic.before(0, { renderer, camera, dimensions });
  } catch { /* ignore */ }
  // Precompile ALL cosmic layers (including hidden CMB, cluster swarms, HEALPix dome, warp) before hiding loader
  if (renderer?.compileAsync) {
    try { await compileChunkForcedVisible(cosmic.scene, cosmic.scene, passTarget(stage)); } catch { /* ignore */ }
  }
  drawRehearsal(cosmic.scene, cosmic.scene, passTarget(stage));
  if (mode === 'film') {
    try {
      const firstSlot = getAct6Cases()[0];
      await hud.rehearseUi?.(firstSlot ? getCaseById(firstSlot.id) : null, nextFrame);
    } catch { /* ignore */ }
  }
  await nextFrame();
  await nextFrame();
  hud.setProgress(100, 'Ready');
  await nextFrame();
  hud.hideLoader();

  // Pointer, 2-finger pinch-to-zoom & wheel interaction helpers
  let dragging = false, dragDist = 0, lastX = 0, lastY = 0;
  const activePointers = new Map();
  let pinchDist = 0;
  const getPinchDist = () => {
    const it = [...activePointers.values()];
    return it.length >= 2 ? Math.hypot(it[0].x - it[1].x, it[0].y - it[1].y) : 0;
  };
  canvas.addEventListener('pointerdown', ev => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    try { canvas.setPointerCapture(ev.pointerId); } catch {}
    if (activePointers.size >= 2) {
      dragging = false;
      dragDist = 999; // suppress tap-pick on pinch release
      pinchDist = getPinchDist();
      return;
    }
    dragging = true; dragDist = 0; lastX = ev.clientX; lastY = ev.clientY;
  });
  const endPointer = (ev, allowTap) => {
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
    if (allowTap && wasDragging && dragDist < 6 && !warp) {
      if (mode === 'map' || (mode === 'free' && freeDomain === 'cosmic')) {
        const rect = canvas.getBoundingClientRect();
        const hit = cosmic.pickHighlight(ev.clientX - rect.left, ev.clientY - rect.top, camera, rect.width, rect.height, curCamX, curCamY, curCamZ, 28, contextVisible);
        if (hit) warpToCase(hit.id);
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
        if (picked) {
          const res = hypotheses.setStageFocus?.(picked);
          if (res) {
            caseOrbit.tZoom = 1.0;
            caseAutoTrack = false;
            hud.setAlphaCenFocus?.(res);
          }
        }
      }
    }
  };
  canvas.addEventListener('pointercancel', ev => endPointer(ev, false));
  canvas.addEventListener('pointermove', ev => {
    if (activePointers.has(ev.pointerId)) {
      activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    }
    if (activePointers.size >= 2) {
      const curD = getPinchDist();
      if (pinchDist > 8 && curD > 8) {
        const ratio = clamp(pinchDist / curD, 0.72, 1.38);
        pinchDist = curD;
        if (mode === 'map') {
          warp = null;
          mapOrbit.tDist = clamp(mapOrbit.tDist * Math.pow(ratio, 1.35), 0.006, 130.0);
        } else if (mode === 'case' || (mode === 'film' && caseFromFilm)) {
          const maxZ = (mode === 'case' && !caseFromFilm) ? 3.6 : 2.4;
          caseOrbit.tZoom = clamp(caseOrbit.tZoom * Math.pow(ratio, 1.25), 0.48, maxZ);
          if (caseAutoTrack && Math.abs(ratio - 1) > 0.02) { caseAutoTrack = false; hud.setPhaseTrackState?.(false); }
        } else if (mode === 'free') {
          if (freeDomain === 'solar' && solarFocus && !freeGlide) {
            solarFocus.tDist = clamp(solarFocus.tDist * Math.pow(ratio, 1.25), solarFocus.minDist, solarFocus.maxDist);
          } else {
            freeGlide = null;
            const step = Math.max(0.02, freePos.length() * 0.45) * (1 - ratio) * 1.8;
            _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
            freePos.addScaledVector(_fwd, step);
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
      if (mode === 'map') {
        warp = null;
        if (dragDist > 4) zoomTargetEntry = null;
        mapOrbit.tAz -= dx * 0.0052;
        mapOrbit.tEl = clamp(mapOrbit.tEl + dy * 0.0046, -1.48, 1.52);
      } else if (mode === 'case' || (mode === 'film' && caseFromFilm)) {
        caseOrbit.tYaw -= dx * 0.0055;
        caseOrbit.tPitch = clamp(caseOrbit.tPitch + dy * 0.0045, -1.1, 1.1);
        if (dragDist > 3) {
          orbitHintTimer = 1.25;
          if (caseAutoTrack) { caseAutoTrack = false; hud.setPhaseTrackState?.(false); }
        }
      } else if (mode === 'free') {
        if (freeGlide) {
          if (dragDist < 4) return;
          const arriveKey = freeGlide.focusOnArrive || null;
          const prog = freeGlide.elapsed / Math.max(0.01, freeGlide.duration);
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
          freeEuler.y -= dx * 0.0042;
          freeEuler.x = clamp(freeEuler.x - dy * 0.0042, -1.48, 1.48);
        }
      } else if (mode === 'film') {
        filmLook.tYaw = clamp(filmLook.tYaw - dx * 0.0022, -0.55, 0.55);
        filmLook.tPitch = clamp(filmLook.tPitch - dy * 0.0018, -0.35, 0.35);
      }
    } else if ((mode === 'map' || (mode === 'free' && freeDomain === 'cosmic')) && !warp) {
      const rect = canvas.getBoundingClientRect();
      const hit = cosmic.pickHighlight(ev.clientX - rect.left, ev.clientY - rect.top, camera, rect.width, rect.height, curCamX, curCamY, curCamZ, 26, contextVisible);
      hoveredIdx = hit ? hit.index : -1;
      if (zoomTargetEntry && hoveredIdx !== zoomTargetEntry.index && hoveredIdx !== -1) {
        zoomTargetEntry = null;
      }
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      hud.setHoverTip?.(hit ? { x: ev.clientX, y: ev.clientY, item: hit.caseObj } : null);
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
    const factor = Math.exp(ev.deltaY * 0.0014);
    lastWheelDir = ev.deltaY < 0 ? -1 : (ev.deltaY > 0 ? 1 : 0);
    if (mode === 'map') {
      warp = null;
      if (ev.deltaY < 0) {
        lastWheelInTime = simTime;
        // Tight, gentle aim-steer only when pointing right on a clickable star (20 px, no sticky lock, no zoom boost).
        const rect = canvas.getBoundingClientRect();
        const hit = cosmic.pickHighlight(ev.clientX - rect.left, ev.clientY - rect.top, camera, rect.width, rect.height, curCamX, curCamY, curCamZ, 20, contextVisible);
        if (hit && hit.caseObj && hit.caseObj.kind !== 'galaxy' && hit.caseObj.kind !== 'nebula') {
          const entry = getHighlightEntry(hit.caseObj.id);
          if (entry && isEnterableUnderFilter(entry)) {
            zoomTargetEntry = entry;
            selectedIdx = entry.index;
          } else {
            zoomTargetEntry = null;
          }
        } else {
          // Clear sticky lock when scrolling over empty space unless the user is already right on top of their selected star.
          if (zoomTargetEntry) {
            const dSel = Math.hypot(zoomTargetEntry.x - mapOrbit.aimX, zoomTargetEntry.y - mapOrbit.aimY, zoomTargetEntry.z - mapOrbit.aimZ);
            if (dSel > 0.025 || mapOrbit.tDist > 0.14) zoomTargetEntry = null;
          }
        }
        if (zoomTargetEntry && isEnterableUnderFilter(zoomTargetEntry)) {
          const kAim = mapOrbit.tDist < 0.25 ? 0.34 : 0.22;
          mapOrbit.tAimX = lerp(mapOrbit.tAimX, zoomTargetEntry.x, kAim);
          mapOrbit.tAimY = lerp(mapOrbit.tAimY, zoomTargetEntry.y, kAim);
          mapOrbit.tAimZ = lerp(mapOrbit.tAimZ, zoomTargetEntry.z, kAim);
          if (mapOrbit.tDist < 0.12) void ensureHypotheses();
        }
      } else {
        zoomTargetEntry = null;
        lastWheelInTime = -99;
      }
      const zoomFactor = Math.exp(ev.deltaY * 0.0016);
      mapOrbit.tDist = clamp(mapOrbit.tDist * zoomFactor, 0.006, 130.0);
    } else if (mode === 'case' || (mode === 'film' && caseFromFilm)) {
      // Natural distance multiplier matching Star Map: scroll in -> closer, scroll out -> exit to Milky Way.
      const maxZ = (mode === 'case' && !caseFromFilm) ? 3.6 : 2.4;
      caseOrbit.tZoom = clamp(caseOrbit.tZoom * factor, 0.48, maxZ);
      if (caseAutoTrack && Math.abs(ev.deltaY) > 12) { caseAutoTrack = false; hud.setPhaseTrackState?.(false); }
    } else if (mode === 'free') {
      if (freeDomain === 'solar' && solarFocus && !freeGlide) {
        solarFocus.tDist = clamp(solarFocus.tDist * factor, solarFocus.minDist, solarFocus.maxDist);
      } else if (!(freeDomain === 'solar' && freeGlide)) {
        // Delta-proportional fine trim (0.25x..4x) so trackpad flicks stay gentle; snaps to Auto when crossing 1.0.
        const dy = clamp(ev.deltaY, -120, 120);
        const prevMul = freeMul;
        freeMul = clamp(freeMul * Math.exp(-dy * 0.0014), 0.25, 4.0);
        if ((prevMul - 1.0) * (freeMul - 1.0) < 0 && Math.abs(freeMul - 1.0) < 0.08) freeMul = 1.0;
        hud.setFreeMul(freeMul);
      }
    }
  }, { passive: false });

  return {
    get mode() { return mode; },
    get time() { return time; },
    get paused() { return isPaused; },
    get stage() { return stage; },
    get activeScene() { return stage.scene; },
    get activeSceneKey() { return activeSceneKey; },
    get camera() { return camera; },
    get renderer() { return renderer; },
    get speedKmS() { return lastSpeedKmS; },
    get dimensions() { return dimensions; },
    get galaxyGovernor() { return cosmic.galaxyGovernor; },
    get cadenceGovernor() { return cadence; },
    get keys() { return keys; },
    get mapOrbit() { return mapOrbit; },
    get caseOrbit() { return caseOrbit; },
    get casePhase() { return casePhase; },
    get caseStagePhase() { return caseStagePhaseSmooth; },
    get caseUnwrappedPhase() { return caseUnwrappedSmooth; },
    get caseAutoTrack() { return caseAutoTrack; },
    get freePos() { return freePos; },
    get freeDomain() { return freeDomain; },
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
    goFreeStop,
    resetFreeSpeed: () => resetFreeSpeed(true),
    clearSolarFocus,
    get hasSolarFocus() { return !!solarFocus; },
    get solarFocusKey() { return solarFocus?.key || null; },
    toggleSolarOrbits() {
      if (!solar?.setOrbitsPaused) return false;
      const p = solar.setOrbitsPaused(!solar.orbitsPaused);
      hud.setSolarOrbitPaused?.(p);
      return p;
    },
    setStageFocus(mode) {
      const res = hypotheses?.setStageFocus?.(mode) ?? null;
      if (res) {
        caseOrbit.tZoom = 1.0;
        caseAutoTrack = false;
        hud.setAlphaCenFocus?.(res);
      }
      return res;
    },
    getStageFocus() { return hypotheses?.getStageFocus?.() ?? null; },
    toggleStageOrbits() { return hypotheses?.setStagePaused?.(!hypotheses?.isStagePaused?.()) ?? false; },
    setMapCamera,
    setMapFilter(f) { applyMapFilter(f); },
    get mapFilter() { return mapFilter; },
    get visibleWalkableCount() { return cosmic.visibleWalkableCount || 0; },
    setCaseModelOverride(modelId) {
      if (!activeCaseObj || activeCaseObj.isContext) return;
      const next = modelId ? String(modelId) : null;
      if (next === activeCaseModelOverride) return;
      activeCaseModelOverride = next;
      // When switching to a physical hypothesis while sitting on a flat baseline, jump to the event center
      // so the viewer immediately sees the morphed 3D animation in action.
      if (next && !caseFromFilm) {
        const [w0, w1] = hud.getLcWindow(activeCaseObj);
        const real = getRealLc(activeCaseObj);
        const landP = clamp((getLandingDay(activeCaseObj, real) - w0) / Math.max(1, w1 - w0), 0.002, 0.998);
        if (Math.abs(casePhase - landP) > 0.06) casePhase = landP;
        casePauseHold = Math.min(casePauseHold, 0.35);
      }
      casePhaseSnap = true;
      caseLastEventIdx = -1;
      caseFluxInit = false;
      hypotheses?.setCase(getEffectiveCase(activeCaseObj));
      hud.setModelOverrideState?.(activeCaseModelOverride, { fromFilm: caseFromFilm });
      morphVeil = Math.max(morphVeil, 0.72);
      stage.request(2);
    },
    refreshActiveCaseLc() {
      if (!activeCaseObj || activeCaseObj.isContext) return;
      dipCache.delete(activeCaseObj.id);
      const real = getRealLc(activeCaseObj);
      if (real && hypotheses) {
        hypotheses.setCase(getEffectiveCase(activeCaseObj));
        const [w0, w1] = hud.getLcWindow(activeCaseObj);
        const landDay = getLandingDay(activeCaseObj, real);
        casePhase = clamp((landDay - w0) / Math.max(1, w1 - w0), 0.002, 0.998);
        casePhaseSnap = true;
        caseLastEventIdx = -1;
        caseFoldPhase = 0.5;
        caseFluxInit = false;
      }
      stage.request(2);
    },
    setContextVisible(v) { contextVisible = !!v; hud.setContextVisibleUi?.(contextVisible); stage.request(2); },
    get contextVisible() { return contextVisible; },
    setRealGalaxiesVisible(v) { realGalaxiesVisible = !!v; cosmic.setState({ realGalaxiesVisible }); stage.request(2); return realGalaxiesVisible; },
    get realGalaxiesVisible() { return realGalaxiesVisible; },
    get realGalaxiesInfo() { return cosmic.realGalaxiesInfo; },
    toggleWarpOverlay() {
      const showing = mapWarpMode === 'on' || (mapWarpMode === 'auto' && Math.abs(mapOrbit.el) < 0.24);
      mapWarpMode = showing ? 'off' : 'on';
      hud.setWarpToggleState?.(mapWarpMode === 'on');
      stage.request(2);
      return mapWarpMode === 'on';
    },
    get allStars() { return allStars; },
    get prewarmState() { return { lean, small, solarWarmed, earthGaiaWarmed, loaded: !!hypotheses, ...prewarmer.state }; },
    togglePlay() { isPaused = !isPaused; if (!isPaused && time >= duration) time = 0; stage.request(); return !isPaused; },
    setPaused(v) { isPaused = !!v; stage.request(); },
    setRate(r) { rate = r; },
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
    closeCase() { activeCaseModelOverride = null; exitCaseToMap(activeCaseObj); },
    exitCaseToMap,
    get docEdition() { return docEdition; },
    prepareFilm,
    get filmPrepPending() { return filmPrepBusy > 0; },
    get filmPrepPct() { return filmPrepPct; },
    whenFilmPrepared() { return filmPrepBusy > 0 ? filmPrep : null; },
    setDocEdition(ed) {
      const next = ed === 'deep' && FEATURES.deepDive ? 'deep' : 'story';
      if (next === docEdition) return docEdition;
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
      let slug = mode;
      let subject = 'Gaia DR4';
      if (activeCaseObj && (mode === 'case' || (mode === 'film' && caseFromFilm))) {
        slug = String(activeCaseObj.id || 'star').slice(0, 24);
        subject = activeCaseObj.shortName
          ? `${activeCaseObj.shortName} (${activeCaseObj.publicId || activeCaseObj.id})`
          : (activeCaseObj.publicId || activeCaseObj.id);
        if (activeCaseModelOverride) subject += ` · Illustrative: ${activeCaseModelOverride}`;
      } else if (mode === 'free' && freeDomain === 'cosmic') {
        const d = freePos.length();
        slug = d > 560 ? 'observable-universe' : d > 110 ? 'cosmic-web' : d > 12 ? 'local-group' : 'milky-way';
        subject = d > 560 ? 'Observable Universe (~93 Gly · ESA/Planck Collaboration)'
          : d > 110 ? 'Cosmic Web (illustrative scale)'
          : 'Milky Way · Gaia DR4';
      } else if (mode === 'free' && freeDomain === 'solar') {
        slug = 'solar-system'; subject = 'Solar System';
      } else if (mode === 'free' && freeDomain === 'earthGaia') {
        slug = 'earth-gaia-l2'; subject = 'Earth & ESA Gaia (L2)';
      } else if (mode === 'map') {
        slug = 'star-map'; subject = 'Milky Way Star Map · Gaia DR4';
      } else {
        const act = findAct(time)?.act;
        slug = act?.id || 'documentary';
        subject = act?.title || 'Gaia DR4';
      }
      const safeSlug = slug.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'view';
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      const filename = `when-stars-grow-dark-${safeSlug}-${stamp}.png`;
      const res = await captureCanvasPng(canvas, {
        filename,
        beforeDraw: () => stage.draw(0, 0),
        prefix: 'WHEN STARS GROW DARK',
        subject,
        credit: 'ESA/Gaia/DPAC',
        withCaption
      });
      if (res.blob) hud.flashScreenshot?.(filename);
      return { width: res.width, height: res.height, filename: res.filename, bytes: res.bytes };
    },
    async ensureAllScenes() {
      await Promise.all([ensureSolar(), ensureEarthGaia(), ensureHypotheses()]);
    },
    async waitFrames(n = 2) {
      for (let i = 0; i < n; i++) await nextFrame();
    },
    dispose() {
      clearTimeout(gateTimer);
      audio.dispose();
      stage.dispose();
    }
  };
}
