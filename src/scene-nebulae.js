// Real NASA/ESA/Hubble/JWST/Spitzer deep-sky nebulae anchored at their true
// 3D Galactic (l, b, distance) positions inside the Milky Way.
// Strictly visual context (NOT part of the Gaia DR4 dip candidate catalogue).
// Textures are lazy-loaded on the first frame nebulae become visible, or earlier via prefetch():
// the engine prefetches them while the loader is up and uploads them one by one through an
// off-thread ImageBitmap decode, so the first nebula frame in Act 1 does no image work at all.

import * as T from 'three';
import { galToGalaxyUnits } from './config.js';
import { clamp, smooth } from '/saltkit/engine/math.js';

function makeNebula(spec) {
  const pos = galToGalaxyUnits(spec.gal_l, spec.gal_b, spec.distLy);
  return {
    ...spec,
    source_id: null,
    isContext: true,
    kind: 'nebula',
    x: pos[0],
    y: pos[1],
    z: pos[2],
    coordsExact: true,
    statusBadge: 'TELESCOPE CONTEXT · NOT IN DATASET',
    classLabel: `${spec.telescope} Image · Not in Catalogue`
  };
}

export const DEEP_SKY_NEBULAE = [
  makeNebula({
    id: 'M1_CRAB',
    publicId: 'Crab Nebula (M1)',
    shortId: 'M1 Crab',
    shortName: 'Supernova remnant (AD 1054)',
    headlineMetric: '6,500 ly',
    headlineUnit: 'Taurus · Hubble',
    distLy: 6500,
    distLabel: '~6,500 ly',
    gal_l: 184.56,
    gal_b: -5.78,
    file: 'crab.webp',
    nasaId: 'PIA03606',
    telescope: 'NASA/ESA Hubble',
    credit: 'NASA/ESA Hubble · PIA03606',
    constellation: 'Taurus',
    wavelength: 'Visible light (optical mosaic)',
    realSizeLy: '~11 ly across',
    summary: 'The glowing expanding debris cloud left behind by a supernova recorded by astronomers in the year 1054. At its centre spins a dense pulsar roughly 30 times per second, lighting up the tangled blue synchrotron interior and reddish ionized gas filaments.',
    size: 0.036,
    viewDist: 0.056,
    gain: 0.96,
    roll: 0.08
  }),
  makeNebula({
    id: 'NGC7293_HELIX',
    publicId: 'Helix Nebula (NGC 7293)',
    shortId: 'Helix',
    shortName: 'Nearby planetary nebula',
    headlineMetric: '655 ly',
    headlineUnit: 'Aquarius · Hubble/NOAO',
    distLy: 655,
    distLabel: '~655 ly',
    gal_l: 36.16,
    gal_b: -57.12,
    file: 'helix.webp',
    nasaId: 'PIA18164',
    telescope: 'NASA/ESA Hubble & NOAO',
    credit: 'NASA/ESA Hubble/NOAO · PIA18164',
    constellation: 'Aquarius',
    wavelength: 'Visible light (composite)',
    realSizeLy: '~2.9 ly across (inner ring)',
    summary: 'One of the closest planetary nebulae to Earth, formed as a Sun-like star gently shed its outer gas layers near the end of its life. The blazing white dwarf left at the core energizes the surrounding gas shell and thousands of dense comet-shaped knots.',
    size: 0.015,
    viewDist: 0.025,
    gain: 1.04,
    roll: -0.14,
    azOff: 0.92,
    elOff: 0.34
  }),
  makeNebula({
    id: 'M57_RING',
    publicId: 'Ring Nebula (M57)',
    shortId: 'M57 Ring',
    shortName: 'Planetary nebula in Lyra',
    headlineMetric: '2,570 ly',
    headlineUnit: 'Lyra · Hubble',
    distLy: 2570,
    distLabel: '~2,570 ly',
    gal_l: 63.17,
    gal_b: 13.98,
    file: 'ring.webp',
    nasaId: 'GSFC_20171208_Archive_e001464',
    telescope: 'NASA/ESA Hubble',
    credit: 'NASA/ESA Hubble · GSFC_20171208_Archive_e001464',
    constellation: 'Lyra',
    wavelength: 'Visible light (Hubble WFC3)',
    realSizeLy: '~2.6 ly across',
    summary: 'Despite looking like a flat glowing ring, M57 is actually a barrel-shaped shell of expelled gas viewed almost straight down its open end. A hot, fading white dwarf sits dead centre, illuminating inner blue helium and outer orange-red nitrogen and oxygen.',
    size: 0.026,
    viewDist: 0.042,
    gain: 1.06,
    roll: 0.22,
    azOff: 0.32,
    elOff: 0.12
  }),
  makeNebula({
    id: 'M2_9_TWINJET',
    publicId: 'Twin Jet Nebula (M2-9)',
    shortId: 'Twin Jet',
    shortName: 'Bipolar planetary nebula',
    headlineMetric: '2,100 ly',
    headlineUnit: 'Ophiuchus · Hubble',
    distLy: 2100,
    distLabel: '~2,100 ly',
    gal_l: 10.90,
    gal_b: 18.06,
    file: 'twinjet.webp',
    nasaId: 'GSFC_20171208_Archive_e000637',
    telescope: 'ESA/Hubble & NASA',
    credit: 'ESA/Hubble & NASA · GSFC_20171208_Archive_e000637',
    constellation: 'Ophiuchus',
    wavelength: 'Visible light (Hubble)',
    realSizeLy: '~1.4 ly long (wings)',
    summary: 'A luminous pair of twin gas jets sculpted by two closely orbiting stars inside a dense dusty disc, likely launched roughly 1,200 years ago. The central binary sweeps glowing shock waves along both iridescent wings. (Distance estimates range roughly 2,100 to 4,200 ly.)',
    size: 0.026,
    viewDist: 0.042,
    gain: 1.02,
    roll: -0.32,
    azOff: 0.44,
    elOff: 0.16
  }),
  makeNebula({
    id: 'M42_ORION',
    publicId: 'Orion Nebula (M42)',
    shortId: 'M42 Orion',
    shortName: 'Closest massive star-forming region',
    headlineMetric: '1,344 ly',
    headlineUnit: 'Orion · Spitzer IR',
    distLy: 1344,
    distLabel: '~1,344 ly',
    gal_l: 209.01,
    gal_b: -19.38,
    file: 'orion.webp',
    nasaId: 'PIA08653',
    telescope: 'NASA/JPL Spitzer',
    credit: 'NASA/JPL-Caltech Spitzer · PIA08653',
    constellation: 'Orion',
    wavelength: 'Infrared (Spitzer IRAC)',
    realSizeLy: '~24 ly across',
    summary: 'The nearest massive star-forming nursery to Earth, visible to the naked eye as the fuzzy middle star of Orion\'s sword. Spitzer\'s infrared view peers right through thick opaque dust to reveal swirling wispy clouds and young stars still wrapped in dusty planet-forming discs.',
    size: 0.022,
    viewDist: 0.036,
    gain: 0.90,
    roll: 0.12,
    azOff: 0.62,
    elOff: 0.24
  }),
  makeNebula({
    id: 'NGC3324_CARINA',
    publicId: 'Carina Nebula (NGC 3324)',
    shortId: 'Carina',
    shortName: 'Cosmic Cliffs star-forming edge',
    headlineMetric: '7,600 ly',
    headlineUnit: 'Carina · JWST NIRCam',
    distLy: 7600,
    distLabel: '~7,600 ly',
    gal_l: 286.22,
    gal_b: -0.17,
    file: 'carina.webp',
    nasaId: 'carina_nebula',
    telescope: 'NASA/ESA/CSA JWST',
    credit: 'NASA/ESA/CSA/STScI JWST · carina_nebula',
    constellation: 'Carina',
    wavelength: 'Near-infrared (JWST NIRCam)',
    realSizeLy: '~16 ly wide ridge (peaks ~7 ly tall)',
    summary: 'Known as the Cosmic Cliffs, this image captures the sculpted rim of a giant gaseous cavity (NGC 3324) inside the Carina star-forming complex. Intense ultraviolet radiation and winds from newborn massive stars erode the dusty amber mountain wall while revealing glittering background stars and galaxies.',
    size: 0.046,
    viewDist: 0.072,
    gain: 0.74,
    roll: -0.06
  }),
  makeNebula({
    id: 'NGC6543_CATEYE',
    publicId: "Cat's Eye Nebula (NGC 6543)",
    shortId: "Cat's Eye",
    shortName: 'Concentric-shell planetary nebula',
    headlineMetric: '3,300 ly',
    headlineUnit: 'Draco · Hubble',
    distLy: 3300,
    distLabel: '~3,300 ly',
    gal_l: 96.47,
    gal_b: 29.95,
    file: 'cateye.webp',
    nasaId: 'GSFC_20171208_Archive_e002155',
    telescope: 'NASA/ESA Hubble',
    credit: 'NASA/ESA Hubble · GSFC_20171208_Archive_e002155',
    constellation: 'Draco',
    wavelength: 'Visible light (Hubble ACS)',
    realSizeLy: '~0.4 ly inner core (~3 ly halo)',
    summary: 'Eleven or more faint concentric shells of gas surround the brilliant knotty heart of the Cat\'s Eye. The dying central star ejected its outer mass in a rhythm of pulses roughly every 1,500 years, leaving a three-dimensional bullseye in space. (Gaia DR3 parallax places it around 4,900 to 5,300 ly vs classic ~3,300 ly.)',
    size: 0.030,
    viewDist: 0.048,
    gain: 1.02,
    roll: 0.14
  }),
  makeNebula({
    id: 'MYCN18_HOURGLASS',
    publicId: 'Hourglass Nebula (MyCn18)',
    shortId: 'Hourglass',
    shortName: 'Engraved bipolar planetary nebula',
    headlineMetric: '8,000 ly',
    headlineUnit: 'Musca · Hubble',
    distLy: 8000,
    distLabel: '~8,000 ly',
    gal_l: 307.55,
    gal_b: -4.94,
    file: 'hourglass.webp',
    nasaId: 'PIA14442',
    telescope: 'NASA/ESA Hubble',
    credit: 'NASA/ESA Hubble · PIA14442',
    constellation: 'Musca',
    wavelength: 'Visible light (Hubble WFPC2)',
    realSizeLy: '~1.5 ly across',
    summary: 'A dramatic hourglass-shaped shell carved when a fast stellar wind from a dying star slams into an older, denser belt of gas around its equator. Notice the tiny central star sitting slightly off-centre inside the glowing green inner eye.',
    size: 0.036,
    viewDist: 0.056,
    gain: 1.08,
    roll: -0.10
  }),
  makeNebula({
    id: 'NGC7635_BUBBLE',
    publicId: 'Bubble Nebula (NGC 7635)',
    shortId: 'Bubble',
    shortName: 'Stellar-wind emission shell',
    headlineMetric: '7,100 ly',
    headlineUnit: 'Cassiopeia · Hubble',
    distLy: 7100,
    distLabel: '~7,100 ly',
    gal_l: 112.22,
    gal_b: 0.22,
    file: 'bubble.webp',
    nasaId: 'GSFC_20171208_Archive_e000383',
    telescope: 'NASA/ESA Hubble',
    credit: 'NASA/ESA Hubble · GSFC_20171208_Archive_e000383',
    constellation: 'Cassiopeia',
    wavelength: 'Visible light (Hubble WFC3)',
    realSizeLy: '~7 ly across',
    summary: 'A remarkably round glowing bubble blown outward by ferocious stellar winds (over 6 million km/h) from a single blisteringly hot star roughly 45 times the mass of the Sun. The bright star sits off-centre because the surrounding cold gas cloud is denser on one side.',
    size: 0.040,
    viewDist: 0.062,
    gain: 1.22,
    roll: 0.04
  }),
  makeNebula({
    id: 'M16_PILLARS',
    publicId: 'Pillars of Creation (M16)',
    shortId: 'M16 Pillars',
    shortName: 'Eagle Nebula star-forming columns',
    headlineMetric: '5,700 ly',
    headlineUnit: 'Serpens · Hubble IR',
    distLy: 5700,
    distLabel: '~5,700 ly',
    gal_l: 16.95,
    gal_b: 0.79,
    file: 'pillars.webp',
    nasaId: 'GSFC_20171208_Archive_e000842',
    telescope: 'NASA/ESA Hubble',
    credit: 'NASA/ESA Hubble · GSFC_20171208_Archive_e000842',
    constellation: 'Serpens',
    wavelength: 'Near-infrared (Hubble WFC3/IR)',
    realSizeLy: '~4 to 5 ly tall pillars',
    summary: 'Towering trunks of cool interstellar hydrogen and dust inside the Eagle Nebula (M16), sculpted and slowly evaporated by ultraviolet light from nearby newborn stars. Hubble\'s infrared camera renders the columns semi-transparent, showing newborn protostars tucked into their glowing tips.',
    size: 0.038,
    viewDist: 0.060,
    gain: 0.92,
    roll: 0.0
  })
];

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    // Textures are stored top row first (flipY = false, so they can be uploaded as ImageBitmaps);
    // flipping v here samples exactly the pixels the former flipY = true upload did.
    vUv = vec2(uv.x, 1.0 - uv.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uGain;
  uniform float uBlackFloor;
  uniform vec3 uTint;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p);
    if (r >= 0.495) discard;
    vec3 raw = texture2D(uMap, vUv).rgb;
    vec3 col = max(raw - vec3(uBlackFloor), vec3(0.0)) / (1.0 - uBlackFloor);
    // Double-layered circular feather guarantees zero visible quad boundary against black space or Milky Way glow.
    float vig = smoothstep(0.495, 0.24, r);
    vig *= vig;
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float softCut = smoothstep(0.0008, 0.014, luma);
    float a = uOpacity * vig * softCut;
    if (a <= 0.001) discard;
    vec3 outCol = col * uTint * uGain * a;
    gl_FragColor = vec4(outCol, clamp(a, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function buildNebulaeGroup({ assetRoot = './assets/' } = {}) {
  const group = new T.Group();
  group.name = 'Deep-sky telescope nebulae (context, lazy)';
  group.visible = false;

  const sharedGeo = new T.PlaneGeometry(1, 1);
  const items = [];
  const textures = [];
  let loadStarted = false;
  let disposed = false;

  for (const spec of DEEP_SKY_NEBULAE) {
    const anchor = new T.Group();
    anchor.name = spec.publicId;
    anchor.position.set(spec.x, spec.y, spec.z);
    anchor.visible = false;

    const makeLayer = (scale, zOff, rotZ, tint, blackFloor) => {
      const mat = new T.ShaderMaterial({
        name: `${spec.shortId} nebula layer`,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        uniforms: {
          uMap: { value: null },
          uOpacity: { value: 0 },
          uGain: { value: spec.gain },
          uBlackFloor: { value: blackFloor },
          uTint: { value: new T.Color(tint[0], tint[1], tint[2]) }
        },
        vertexShader: VERT,
        fragmentShader: FRAG
      });
      const mesh = new T.Mesh(sharedGeo, mat);
      mesh.scale.setScalar(spec.size * scale);
      mesh.position.z = zOff;
      mesh.rotation.z = rotZ;
      mesh.frustumCulled = false;
      mesh.renderOrder = 8;
      anchor.add(mesh);
      return { mesh, mat };
    };

    // Main front image + subtle offset halo plane for gentle 3D depth without ghosting crisp filaments.
    const front = makeLayer(1.0, 0, spec.roll, [1.0, 1.0, 1.0], 0.008);
    const back = makeLayer(1.04, -spec.size * 0.14, spec.roll + 0.05, [0.84, 0.90, 1.08], 0.014);
    back.mesh.renderOrder = 7;

    group.add(anchor);
    items.push({ spec, anchor, front, back, ready: false });
  }

  // GPU upload queue: one texture per ~2 frames through the optional uploader (off-thread
  // ImageBitmap decode + initTexture). Without an uploader a texture is used as soon as it loads.
  let uploader = null;
  const uploadQueue = [];
  let pumping = false;
  const attach = (it, tex) => {
    if (disposed) return;
    it.front.mat.uniforms.uMap.value = tex;
    it.back.mat.uniforms.uMap.value = tex;
    it.ready = true;
  };
  function pumpUploads() {
    if (pumping) return;
    pumping = true;
    const step = async () => {
      const job = uploadQueue.shift();
      if (!job || disposed) { pumping = false; return; }
      try { await uploader(job.tex); } catch { /* fall back to the regular upload on first use */ }
      attach(job.it, job.tex);
      setTimeout(step, 34);
    };
    void step();
  }

  function ensureLoaded() {
    if (loadStarted || disposed) return;
    loadStarted = true;
    const loader = new T.TextureLoader();
    const base = assetRoot + 'nebulae/';
    for (const it of items) {
      loader.load(
        base + it.spec.file,
        (tex) => {
          if (disposed) { tex.dispose(); return; }
          tex.colorSpace = T.SRGBColorSpace;
          tex.flipY = false;
          tex.wrapS = T.ClampToEdgeWrapping;
          tex.wrapT = T.ClampToEdgeWrapping;
          tex.minFilter = T.LinearMipmapLinearFilter;
          tex.magFilter = T.LinearFilter;
          tex.generateMipmaps = true;
          tex.needsUpdate = true;
          textures.push(tex);
          if (uploader) {
            uploadQueue.push({ it, tex });
            pumpUploads();
          } else {
            attach(it, tex);
          }
        },
        undefined,
        (err) => { console.warn('Nebula load failed:', it.spec.file, err?.message || err); }
      );
    }
  }

  /** Start loading now (e.g. behind the loader) and upload each texture via `upload(tex)`. */
  function prefetch(upload) {
    if (typeof upload === 'function' && !loadStarted) uploader = upload;
    ensureLoaded();
  }

  function update(opacity, camera, camX, camY, camZ) {
    const op = clamp(opacity || 0, 0, 1.5);
    if (op <= 0.002) {
      group.visible = false;
      return;
    }
    ensureLoaded();
    group.visible = true;
    const q = camera?.quaternion;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.ready) { it.anchor.visible = false; continue; }
      const s = it.spec;
      const dx = s.x - camX;
      const dy = s.y - camY;
      const dz = s.z - camZ;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 4.2 || dist < s.size * 0.18) {
        it.anchor.visible = false;
        continue;
      }
      it.anchor.visible = true;
      if (q) it.anchor.quaternion.copy(q);
      // Soft luminous presence from mid-range; crisp, full richness on close-up inspection.
      const nearBoost = 0.58 + 0.54 * smooth(1.6, 0.14, dist);
      const farFade = smooth(4.2, 2.2, dist);
      const a = op * nearBoost * farFade;
      // Gently attenuate back parallax layer when far away so distant jewels stay razor crisp.
      const backMul = 0.10 + 0.08 * smooth(0.55, 0.08, dist);
      it.front.mat.uniforms.uOpacity.value = a * 0.94;
      it.back.mat.uniforms.uOpacity.value = a * backMul;
    }
  }

  function dispose() {
    disposed = true;
    sharedGeo.dispose();
    for (const it of items) {
      it.front.mat.dispose();
      it.back.mat.dispose();
    }
    for (const tex of textures) tex.dispose();
    textures.length = 0;
  }

  return { group, items, update, prefetch, dispose };
}
