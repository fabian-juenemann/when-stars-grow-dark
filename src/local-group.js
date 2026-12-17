// Always-visible realistic 3D Local Group neighbor galaxies at true Galactic coordinates:
// - Large Magellanic Cloud (LMC, ~163 kly)
// - Small Magellanic Cloud (SMC, ~200 kly)
// - Sagittarius Dwarf Spheroidal (Sgr dSph, ~65 kly)
// - Andromeda Galaxy (M31, ~2.54 Mly) with dwarf elliptical companions M32 & M110
// - Triangulum Galaxy (M33, ~2.73 Mly)
//
// Scale matches config.js: 1.0 unit = 50,000 ly, Sun at (+0.53, +0.0013, 0).

import * as T from 'three';
import { clamp, random } from '/saltkit/engine/math.js';
import { equToGal, galToGalaxyUnits } from './config.js';

function hms(h, m, s) { return (h + m / 60 + s / 3600) * 15; }
function dms(sign, d, m, s) { return sign * (d + m / 60 + s / 3600); }

function specToPos(raDeg, decDeg, distLy) {
  const [l, b] = equToGal(raDeg, decDeg);
  const pos = galToGalaxyUnits(l, b, distLy);
  return { l: +l.toFixed(2), b: +b.toFixed(2), x: pos[0], y: pos[1], z: pos[2] };
}

export const LOCAL_GROUP_SPECS = [
  {
    id: 'LMC',
    name: 'Large Magellanic Cloud',
    short: 'LMC',
    kind: 'irregular',
    distLy: 163_000,
    distLabel: '~163 kly',
    radius: 0.78,
    tilt: [0.62, -0.45, 0.35],
    ...specToPos(hms(5, 23, 34), dms(-1, 69, 45, 22), 163_000)
  },
  {
    id: 'SMC',
    name: 'Small Magellanic Cloud',
    short: 'SMC',
    kind: 'irregular',
    distLy: 200_000,
    distLabel: '~200 kly',
    radius: 0.48,
    tilt: [-0.48, 0.52, -0.28],
    ...specToPos(hms(0, 52, 45), dms(-1, 72, 49, 43), 200_000)
  },
  {
    id: 'SGR_D',
    name: 'Sagittarius Dwarf',
    short: 'Sgr dSph',
    kind: 'dwarf',
    distLy: 65_000,
    distLabel: '~65 kly',
    radius: 0.24,
    ...specToPos(hms(18, 55, 19.5), dms(-1, 30, 32, 43), 65_000)
  },
  {
    id: 'M31',
    name: 'Andromeda Galaxy (M31)',
    short: 'M31',
    kind: 'spiral',
    distLy: 2_540_000,
    distLabel: '~2.54 Mly',
    radius: 3.1,
    arms: 2,
    twist: 5.4,
    coreTint: [255, 236, 204],
    armTint: [158, 188, 238],
    dustStrength: 0.52,
    tilt: [1.18, 0.62, -0.44],
    companions: [
      { offset: [0.18, 0.14, 0.28], size: 0.42, tint: 'rgba(255,232,196,0.72)' }, // M32
      { offset: [-0.72, 0.42, -0.58], size: 0.78, tint: 'rgba(236,228,214,0.52)' } // M110
    ],
    ...specToPos(hms(0, 42, 44.3), dms(1, 41, 16, 9), 2_540_000)
  },
  {
    id: 'M33',
    name: 'Triangulum Galaxy (M33)',
    short: 'M33',
    kind: 'spiral',
    distLy: 2_730_000,
    distLabel: '~2.73 Mly',
    radius: 1.38,
    arms: 3,
    twist: 3.6,
    coreTint: [248, 240, 224],
    armTint: [142, 188, 252],
    dustStrength: 0.30,
    tilt: [0.82, -0.52, 0.36],
    ...specToPos(hms(1, 33, 50.9), dms(1, 30, 39, 36), 2_730_000)
  }
];

function makeSpiralTexture(spec, lean) {
  const sz = lean ? 256 : 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = sz;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(sz, sz);
  const rnd = random(spec.id === 'M31' ? 31041 : 33030);
  const [cr, cg, cb] = spec.coreTint;
  const [ar, ag, ab] = spec.armTint;
  const arms = spec.arms || 2;
  const twist = spec.twist || 4.8;
  const half = sz * 0.5;

  for (let y = 0; y < sz; y++) {
    const dy = (y - half) / half;
    for (let x = 0; x < sz; x++) {
      const dx = (x - half) / half;
      const r = Math.hypot(dx, dy);
      if (r >= 0.99) continue;
      const ang = Math.atan2(dy, dx);
      const logR = Math.log(r + 0.045);
      const phase = ang * arms - logR * twist;
      const armWave = 0.5 + 0.5 * Math.cos(phase);
      const arm2 = 0.5 + 0.5 * Math.cos(phase * 2.0 + 0.9);
      const clumpy = 0.72 + 0.28 * Math.sin(dx * 28 + dy * 19) * Math.cos(dx * 17 - dy * 31);
      const spiral = (Math.pow(armWave, 2.2) * 0.78 + Math.pow(arm2, 3.0) * 0.28) * clumpy;
      const dustPhase = Math.sin(phase - 0.55);
      const dust = Math.max(0, dustPhase) * spec.dustStrength * Math.exp(-Math.pow((r - 0.36) / 0.28, 2));

      const bulge = Math.exp(-r * r * (spec.id === 'M31' ? 42.0 : 58.0));
      const disc = Math.exp(-r * (spec.id === 'M31' ? 3.1 : 3.4)) * (1 - clamp((r - 0.72) / 0.27, 0, 1));
      const armGlow = disc * (0.24 + 0.95 * spiral) * (1 - dust);
      const total = clamp(bulge * 1.45 + armGlow * 0.92, 0, 1.4);
      const coreMix = clamp(bulge / (bulge + armGlow + 0.08), 0, 1);

      let R = (ar * (1 - coreMix) + cr * coreMix) * total;
      let G = (ag * (1 - coreMix) + cg * coreMix) * total;
      let B = (ab * (1 - coreMix) + cb * coreMix) * total;
      const a = clamp(bulge * 1.1 + armGlow * 0.88, 0, 1);
      const o = (y * sz + x) * 4;
      img.data[o]     = clamp(Math.round(R), 0, 255);
      img.data[o + 1] = clamp(Math.round(G), 0, 255);
      img.data[o + 2] = clamp(Math.round(B), 0, 255);
      img.data[o + 3] = clamp(Math.round(a * 255), 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Sprinkle delicate star-forming H II rose knots & bright OB star associations along the spiral arms.
  const knots = lean ? 36 : 90;
  for (let i = 0; i < knots; i++) {
    const arm = i % arms;
    const r = 0.14 + Math.pow(rnd(), 0.85) * 0.58;
    const a = (arm * Math.PI * 2) / arms + Math.log(r + 0.045) * (twist / arms) + (rnd() - 0.5) * 0.28;
    const px = half + Math.cos(a) * r * half;
    const py = half + Math.sin(a) * r * half;
    const rad = 1.5 + rnd() * (spec.id === 'M33' ? 5.5 : 4.2);
    const isHii = rnd() < 0.34;
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, isHii ? 'rgba(242,148,176,0.42)' : 'rgba(188,218,255,0.38)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new T.CanvasTexture(cv);
  tex.name = `${spec.short} spiral texture`;
  tex.colorSpace = T.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Gaia-mapped SB(s)m morphology for the Large Magellanic Cloud (~163 kly):
// prominent off-center warm ivory-gold bar, single sweeping asymmetric northern/eastern
// blue-white spiral arm, clumpy OB associations, subtle dust etching, and the bright
// Tarantula Nebula (30 Doradus) starburst complex on the NE end of the bar.
function makeLmcTexture(lean) {
  const sz = lean ? 256 : 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = sz;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(sz, sz);
  const half = sz * 0.5;
  const rnd = random(16301);

  const cosB = Math.cos(0.24), sinB = Math.sin(0.24);
  for (let y = 0; y < sz; y++) {
    const dy = (y - half) / half; // -Y is north/top in canvas
    for (let x = 0; x < sz; x++) {
      const dx = (x - half) / half;
      const r = Math.hypot(dx, dy);
      if (r >= 0.99) continue;

      // Multi-scale mottled star-cloud texture (prevents smooth oval/pill look)
      const n1 = 0.5 + 0.5 * Math.sin(dx * 15.3 + dy * 11.7) * Math.cos(dx * 12.1 - dy * 17.4);
      const n2 = 0.5 + 0.5 * Math.sin(dx * 34.2 - dy * 25.6 + 1.4) * Math.cos(dx * 28.8 + dy * 37.2);
      const n3 = 0.5 + 0.5 * Math.sin(dx * 61.0 + dy * 49.0 - 0.8) * Math.cos(dx * 53.0 - dy * 67.0);
      const clump = 0.54 + 0.24 * n1 + 0.16 * n2 + 0.14 * n3;

      // Full continuous asymmetric stellar disc / irregular halo (fills the interior cleanly, NO hollow donut gap!)
      const hx = (dx - 0.02) * 1.18;
      const hy = (dy + 0.02) * 1.30;
      const hr = Math.hypot(hx, hy);
      const innerDisc = Math.exp(-hr * hr * 7.5) * (0.58 + 0.42 * n1);
      const halo = Math.exp(-hr * hr * 3.0) * (1 - clamp((hr - 0.66) / 0.32, 0, 1)) * 0.34 * (0.72 + 0.36 * clump);

      // Characteristic long, slightly off-center central bar (bright warm ivory-gold streak, shifted slightly SW)
      const bx0 = dx + 0.03;
      const by0 = dy - 0.07;
      const bx = bx0 * cosB - by0 * sinB;
      const by = bx0 * sinB + by0 * cosB;
      const barW = 0.105 + 0.042 * Math.exp(-bx * bx * 11.0);
      const bar = Math.exp(-(bx * bx) / (0.39 * 0.39) - (by * by) / (barW * barW)) * (0.78 + 0.32 * clump);

      // Single sweeping asymmetric northern/eastern spiral arm (broader, softer, tightly attached to the disc & bar)
      const ax = dx;
      const ay = dy + 0.01;
      const ar = Math.hypot(ax, ay);
      let ang = Math.atan2(-ay, ax); // 0 = east (+X), +PI/2 = north (-Y), PI = west (-X)
      if (ang < -0.6) ang += Math.PI * 2;
      const armT = clamp((ang + 0.30) / 4.05, 0, 1);
      const rArm = 0.18 + 0.28 * Math.pow(armT, 0.85);
      const armWidth = 0.125 + 0.075 * armT;
      const armEnv = Math.sin(clamp(armT, 0, 1) * Math.PI) * (ang >= -0.35 && ang <= 3.90 ? 1 : 0);
      // Softly break the arm into irregular cloudy patches (never a crisp wireframe arc)
      const armBreak = 0.55 + 0.45 * Math.sin(ang * 4.3 + 0.7) * Math.cos(ang * 2.1 - 0.4);
      const armMain = Math.exp(-Math.pow((ar - rArm) / armWidth, 2)) * Math.pow(armEnv, 0.78) * armBreak * 0.54 * (0.60 + 0.55 * clump);

      // Fainter fragmented southern/western tidal wisp
      const spurT = clamp((ang - 3.35) / 1.75, 0, 1);
      const rSpur = 0.28 + 0.22 * spurT;
      const spurEnv = Math.sin(spurT * Math.PI) * (ang >= 3.30 && ang <= 5.15 ? 1 : 0);
      const armSpur = Math.exp(-Math.pow((ar - rSpur) / 0.12, 2)) * spurEnv * 0.24 * clump;

      // Subtle mottled dust etching along the northern flank of the bar
      const dustBand = Math.exp(-(bx * bx) / (0.30 * 0.30) - Math.pow((by + 0.055) / 0.048, 2)) * (0.40 + 0.60 * n2);
      const dustAtten = 1.0 - 0.24 * dustBand;

      const warmPop = (bar * 1.18 + innerDisc * 0.48 + halo * 0.24) * dustAtten;
      const bluePop = (innerDisc * 0.38 + halo * 0.72 + armMain + armSpur) * dustAtten;

      const R = warmPop * 255 + bluePop * 156;
      const G = warmPop * 240 + bluePop * 194;
      const B = warmPop * 212 + bluePop * 252;
      const a = clamp((warmPop * 0.92 + bluePop * 0.86) * (1 - clamp((r - 0.80) / 0.19, 0, 1)), 0, 1);
      const o = (y * sz + x) * 4;
      img.data[o]     = clamp(Math.round(R), 0, 255);
      img.data[o + 1] = clamp(Math.round(G), 0, 255);
      img.data[o + 2] = clamp(Math.round(B), 0, 255);
      img.data[o + 3] = clamp(Math.round(a * 255), 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Clumpy OB associations & H II nebulae concentrated along the bar and sweeping arm
  const knots = lean ? 55 : 130;
  for (let i = 0; i < knots; i++) {
    let nx, ny;
    if (i < knots * 0.34) {
      const ang = -0.25 + Math.pow(rnd(), 0.85) * 4.0;
      const t = clamp((ang + 0.30) / 4.05, 0, 1);
      const rr = (0.18 + 0.28 * Math.pow(t, 0.85)) + (rnd() + rnd() - 1) * 0.125;
      nx = Math.cos(ang) * rr;
      ny = -0.01 - Math.sin(ang) * rr;
    } else if (i < knots * 0.72) {
      const u = (rnd() + rnd() - 1) * 0.40;
      const v = (rnd() + rnd() - 1) * 0.11;
      nx = -0.03 + u * cosB + v * sinB;
      ny = 0.07 - u * sinB + v * cosB;
    } else {
      const a = rnd() * Math.PI * 2;
      const rr = Math.pow(rnd(), 0.72) * 0.56;
      nx = Math.cos(a) * rr * 1.02;
      ny = Math.sin(a) * rr * 0.88;
    }
    const px = half + nx * half;
    const py = half + ny * half;
    const rad = (0.010 + rnd() * 0.036) * sz;
    const isHii = rnd() < 0.26;
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, isHii ? 'rgba(248,136,178,0.40)' : 'rgba(196,222,255,0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tarantula Nebula (30 Doradus): luminous rose-magenta H II shell + electric blue-white R136 starburst core
  const tx = half + 0.23 * half;
  const ty = half - 0.03 * half;
  const tgOuter = ctx.createRadialGradient(tx, ty, 0, tx, ty, sz * 0.068);
  tgOuter.addColorStop(0.0, 'rgba(255,156,198,0.78)');
  tgOuter.addColorStop(0.32, 'rgba(234,98,154,0.42)');
  tgOuter.addColorStop(0.70, 'rgba(176,78,132,0.12)');
  tgOuter.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = tgOuter;
  ctx.beginPath();
  ctx.arc(tx, ty, sz * 0.068, 0, Math.PI * 2);
  ctx.fill();
  const tgCore = ctx.createRadialGradient(tx, ty, 0, tx, ty, sz * 0.022);
  tgCore.addColorStop(0.0, 'rgba(224,248,255,0.96)');
  tgCore.addColorStop(0.45, 'rgba(255,204,228,0.62)');
  tgCore.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = tgCore;
  ctx.beginPath();
  ctx.arc(tx, ty, sz * 0.022, 0, Math.PI * 2);
  ctx.fill();

  const tex = new T.CanvasTexture(cv);
  tex.name = 'LMC Gaia-mapped barred-spiral texture';
  tex.colorSpace = T.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Gaia-mapped SB(s)m pec morphology for the Small Magellanic Cloud (~200 kly):
// local +X axis is oriented toward the LMC so Shapley's eastern Wing reaches into the Magellanic Bridge.
function makeSmcTexture(lean) {
  const sz = lean ? 192 : 384;
  const cv = document.createElement('canvas');
  cv.width = cv.height = sz;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(sz, sz);
  const half = sz * 0.5;
  const rnd = random(20002);

  // Skewed elongated main bar (~3:1) angled slightly across the centre (classic SMC comma/peanut silhouette)
  const cosS = Math.cos(0.46), sinS = Math.sin(0.46);
  for (let y = 0; y < sz; y++) {
    const dy = (y - half) / half;
    for (let x = 0; x < sz; x++) {
      const dx = (x - half) / half;
      const r = Math.hypot(dx, dy);
      if (r >= 0.99) continue;

      const n1 = 0.5 + 0.5 * Math.sin(dx * 21.0 - dy * 15.0) * Math.cos(dx * 16.0 + dy * 23.0);
      const n2 = 0.5 + 0.5 * Math.sin(dx * 42.0 + dy * 31.0) * Math.cos(dx * 29.0 - dy * 37.0);
      const clump = 0.64 + 0.26 * n1 + 0.20 * n2;

      const sx0 = dx + 0.14;
      const sy0 = dy - 0.02;
      const sx = sx0 * cosS - sy0 * sinS;
      const sy = sx0 * sinS + sy0 * cosS;
      // Slightly fuller SW lobe (sx < 0) and narrower NE lobe (sx > 0)
      const lobe = 1.0 + 0.28 * Math.exp(-Math.pow((sx + 0.18) / 0.16, 2)) + 0.18 * Math.exp(-Math.pow((sx - 0.14) / 0.14, 2));
      const bar = Math.exp(-(sx * sx) / (0.36 * 0.36) - (sy * sy) / (0.115 * 0.115)) * lobe * (0.76 + 0.32 * clump);

      // Shapley's eastern Wing extending directly along +X toward the LMC & Magellanic Bridge
      const wx = dx - 0.24;
      const wy = dy + 0.03 * Math.sin(wx * 4.5);
      const wingT = clamp((dx - 0.0) / 0.72, 0, 1);
      const wingW = 0.14 * (1.0 - 0.45 * wingT) + 0.035;
      const wing = dx > -0.08
        ? Math.exp(-(wx * wx) / (0.36 * 0.36) - (wy * wy) / (wingW * wingW)) * (0.48 + 0.42 * clump) * (0.85 - 0.35 * wingT)
        : 0;

      // Irregular skewed outer envelope (never a symmetrical circle)
      const ex = (dx + 0.02) * 1.05;
      const ey = (dy - 0.02) * 1.55;
      const er = Math.hypot(ex, ey);
      const halo = Math.exp(-er * er * 4.8) * 0.20 * (0.7 + 0.4 * n1);

      const warmPop = bar * 1.05 + halo * 0.42;
      const bluePop = wing * 0.78 + bar * 0.28 + halo * 0.58;

      const R = warmPop * 255 + bluePop * 158;
      const G = warmPop * 238 + bluePop * 198;
      const B = warmPop * 208 + bluePop * 254;
      const a = clamp((warmPop * 0.88 + bluePop * 0.80) * (1 - clamp((r - 0.78) / 0.21, 0, 1)), 0, 1);
      const o = (y * sz + x) * 4;
      img.data[o]     = clamp(Math.round(R), 0, 255);
      img.data[o + 1] = clamp(Math.round(G), 0, 255);
      img.data[o + 2] = clamp(Math.round(B), 0, 255);
      img.data[o + 3] = clamp(Math.round(a * 255), 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Young OB star-forming knots concentrated in the main bar and along Shapley's Wing (NGC 456/460/465)
  const knots = lean ? 34 : 78;
  for (let i = 0; i < knots; i++) {
    let nx, ny;
    if (i < knots * 0.62) {
      const u = (rnd() + rnd() - 1) * 0.38;
      const v = (rnd() + rnd() - 1) * 0.11;
      nx = -0.14 + u * cosS + v * sinS;
      ny = 0.02 - u * sinS + v * cosS;
    } else {
      nx = 0.06 + Math.pow(rnd(), 0.85) * 0.58;
      ny = (rnd() + rnd() - 1) * 0.12 * (1 - 0.4 * nx);
    }
    const px = half + nx * half;
    const py = half + ny * half;
    const rad = (0.012 + rnd() * 0.036) * sz;
    const isHii = rnd() < 0.20;
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, isHii ? 'rgba(246,144,182,0.38)' : 'rgba(188,220,255,0.36)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // NGC 346: brightest H II star-forming region in the NE main bar of the SMC
  const nx346 = half + (-0.02) * half;
  const ny346 = half + (-0.12) * half;
  const ng = ctx.createRadialGradient(nx346, ny346, 0, nx346, ny346, sz * 0.052);
  ng.addColorStop(0.0, 'rgba(222,246,255,0.86)');
  ng.addColorStop(0.35, 'rgba(242,138,180,0.46)');
  ng.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = ng;
  ctx.beginPath();
  ctx.arc(nx346, ny346, sz * 0.052, 0, Math.PI * 2);
  ctx.fill();

  const tex = new T.CanvasTexture(cv);
  tex.name = 'SMC Gaia-mapped irregular texture';
  tex.colorSpace = T.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeGlowSpriteTexture(innerColor, midColor) {
  const sz = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = sz;
  const ctx = cv.getContext('2d');
  const h = sz * 0.5;
  const g = ctx.createRadialGradient(h, h, 1, h, h, h);
  g.addColorStop(0.0, innerColor);
  g.addColorStop(0.28, midColor);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, sz, sz);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Anisotropic 3D star-point clouds matching the PlaneGeometry orientation (XY plane, Z = out-of-plane depth;
// note canvas +Y corresponds to PlaneGeometry -Y, so flip ny -> -ny).
function makeMagellanicStarCloud(isLmc, radius, lean, dotTex) {
  const count = lean ? (isLmc ? 600 : 350) : (isLmc ? 1800 : 1000);
  const rnd = random(isLmc ? 7711 : 8822);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cosB = Math.cos(0.24), sinB = Math.sin(0.24);
  const cosS = Math.cos(0.46), sinS = Math.sin(0.46);
  for (let i = 0; i < count; i++) {
    let nx = 0, ny = 0, nz = 0;
    let rC = 0.85, gC = 0.88, bC = 0.96;
    const p = i / count;
    if (isLmc) {
      if (p < 0.36) {
        // Long offset warm ivory-gold central bar
        const u = (rnd() + rnd() - 1) * 0.41;
        const v = (rnd() + rnd() - 1) * 0.115;
        nx = -0.03 + u * cosB + v * sinB;
        ny = 0.07 - u * sinB + v * cosB;
        nz = (rnd() + rnd() - 1) * 0.11;
        const lum = 0.48 + Math.pow(rnd(), 1.8) * 0.44;
        rC = 1.00 * lum; gC = 0.90 * lum; bC = 0.72 * lum;
      } else if (p < 0.60) {
        // Broad irregular northern/eastern spiral arm
        const ang = -0.28 + Math.pow(rnd(), 0.86) * 4.02;
        const t = clamp((ang + 0.30) / 4.05, 0, 1);
        const rr = (0.18 + 0.28 * Math.pow(t, 0.85)) + (rnd() + rnd() - 1) * (0.12 + 0.05 * t);
        nx = Math.cos(ang) * rr;
        ny = -0.01 - Math.sin(ang) * rr;
        nz = (rnd() + rnd() - 1) * 0.095;
        const lum = 0.38 + Math.pow(rnd(), 2.0) * 0.48;
        if (rnd() < 0.16) { rC = 0.96 * lum; gC = 0.50 * lum; bC = 0.70 * lum; }
        else { rC = 0.68 * lum; gC = 0.84 * lum; bC = 1.00 * lum; }
      } else if (p < 0.67) {
        // Tarantula Nebula (30 Doradus) starburst knot
        const a = rnd() * Math.PI * 2;
        const rr = Math.pow(rnd(), 1.6) * 0.075;
        nx = 0.23 + Math.cos(a) * rr;
        ny = -0.03 + Math.sin(a) * rr;
        nz = (rnd() + rnd() - 1) * 0.055;
        const lum = 0.68 + rnd() * 0.32;
        if (rnd() < 0.42) { rC = 0.80 * lum; gC = 0.96 * lum; bC = 1.00 * lum; }
        else { rC = 1.00 * lum; gC = 0.48 * lum; bC = 0.72 * lum; }
      } else {
        // Continuous filled inner stellar disc & asymmetric outer tidal halo (eliminates hollow ring look)
        const a = rnd() * Math.PI * 2;
        const rr = Math.pow(rnd(), 0.76) * 0.68;
        nx = 0.02 + Math.cos(a) * rr * 1.00;
        ny = -0.02 + Math.sin(a) * rr * 0.86;
        nz = (rnd() + rnd() - 1) * 0.15 * (0.55 + 0.55 * rr);
        const lum = 0.26 + Math.pow(rnd(), 2.15) * 0.44;
        if (rnd() < 0.45) { rC = 0.94 * lum; gC = 0.88 * lum; bC = 0.78 * lum; }
        else { rC = 0.74 * lum; gC = 0.84 * lum; bC = 0.98 * lum; }
      }
    } else {
      if (p < 0.52) {
        // Skewed tidally-puffed main bar (deeper along Z matching Gaia line-of-sight depth)
        const u = (rnd() + rnd() - 1) * 0.40;
        const v = (rnd() + rnd() - 1) * 0.125;
        nx = -0.14 + u * cosS + v * sinS;
        ny = 0.02 - u * sinS + v * cosS;
        nz = (rnd() + rnd() - 1) * 0.22;
        const lum = 0.46 + Math.pow(rnd(), 1.9) * 0.44;
        if (rnd() < 0.30) { rC = 0.68 * lum; gC = 0.84 * lum; bC = 1.00 * lum; }
        else { rC = 1.00 * lum; gC = 0.90 * lum; bC = 0.74 * lum; }
      } else if (p < 0.78) {
        // Shapley's eastern Wing stretching along +X toward the LMC
        const t = Math.pow(rnd(), 0.82);
        nx = 0.04 + t * 0.70;
        ny = (rnd() + rnd() - 1) * (0.14 * (1 - 0.45 * t) + 0.03) - 0.03 * Math.sin((nx - 0.24) * 4.5);
        nz = (rnd() + rnd() - 1) * 0.14;
        const lum = (0.38 + Math.pow(rnd(), 2.0) * 0.48) * (1.0 - 0.42 * t);
        if (rnd() < 0.14) { rC = 0.96 * lum; gC = 0.54 * lum; bC = 0.72 * lum; }
        else { rC = 0.66 * lum; gC = 0.84 * lum; bC = 1.00 * lum; }
      } else {
        // Irregular outer tidal envelope
        const a = rnd() * Math.PI * 2;
        const rr = 0.12 + Math.pow(rnd(), 0.80) * 0.64;
        nx = Math.cos(a) * rr * 1.15;
        ny = Math.sin(a) * rr * 0.70;
        nz = (rnd() + rnd() - 1) * 0.26;
        const lum = 0.22 + Math.pow(rnd(), 2.4) * 0.38;
        rC = 0.82 * lum; gC = 0.86 * lum; bC = 0.96 * lum;
      }
    }
    pos[i * 3] = nx * radius;
    pos[i * 3 + 1] = -ny * radius;
    pos[i * 3 + 2] = nz * radius;
    col[i * 3] = rC; col[i * 3 + 1] = gC; col[i * 3 + 2] = bC;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const mat = new T.PointsMaterial({
    name: isLmc ? 'LMC 3D star cloud' : 'SMC 3D star cloud',
    size: radius * (isLmc ? 0.044 : 0.056),
    sizeAttenuation: true,
    map: dotTex,
    alphaTest: 0.015,
    vertexColors: true,
    transparent: true,
    opacity: isLmc ? 0.78 : 0.70,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const pts = new T.Points(geo, mat);
  pts.frustumCulled = false;
  return { pts, geo, mat };
}

function makeMagellanicBridge(lmcSpec, smcSpec, lean, dotTex) {
  const count = lean ? 110 : 280;
  const rnd = random(2026075);
  const a = new T.Vector3(smcSpec.x, smcSpec.y, smcSpec.z);
  const b = new T.Vector3(lmcSpec.x, lmcSpec.y, lmcSpec.z);
  const mid = a.clone().lerp(b, 0.52);
  // Subtle tidal bow slightly away from the Milky Way disc (real HI/stellar Magellanic Bridge curve)
  mid.y -= 0.14;
  mid.z -= 0.10;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const t = 0.12 + rnd() * 0.76;
    const it = 1 - t;
    const bx = it * it * a.x + 2 * it * t * mid.x + t * t * b.x;
    const by = it * it * a.y + 2 * it * t * mid.y + t * t * b.y;
    const bz = it * it * a.z + 2 * it * t * mid.z + t * t * b.z;
    const spread = 0.11 + 0.09 * Math.sin(t * Math.PI);
    pos[i * 3] = bx + (rnd() + rnd() - 1) * spread;
    pos[i * 3 + 1] = by + (rnd() + rnd() - 1) * spread * 0.78;
    pos[i * 3 + 2] = bz + (rnd() + rnd() - 1) * spread;
    const env = Math.sin(t * Math.PI);
    const lum = (0.18 + Math.pow(rnd(), 2.2) * 0.44) * (0.45 + 0.55 * env);
    col[i * 3] = 0.66 * lum;
    col[i * 3 + 1] = 0.82 * lum;
    col[i * 3 + 2] = 1.00 * lum;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const mat = new T.PointsMaterial({
    name: 'Magellanic Bridge tidal stream',
    size: 0.032,
    sizeAttenuation: true,
    map: dotTex,
    alphaTest: 0.015,
    vertexColors: true,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const pts = new T.Points(geo, mat);
  pts.frustumCulled = false;
  return { pts, geo, mat };
}

export function buildLocalGroup({ lean = false } = {}) {
  const group = new T.Group();
  group.name = 'Local Group Neighbor Galaxies';
  const disposables = [];
  const fadeMats = [];

  const warmCoreTex = makeGlowSpriteTexture('rgba(255,244,222,0.92)', 'rgba(232,206,164,0.22)');
  const coolCoreTex = makeGlowSpriteTexture('rgba(226,238,255,0.78)', 'rgba(156,184,232,0.18)');
  const dwarfTex = makeGlowSpriteTexture('rgba(244,230,206,0.46)', 'rgba(186,168,148,0.12)');
  const starDotTex = makeGlowSpriteTexture('rgba(255,255,255,1.0)', 'rgba(255,255,255,0.28)');
  disposables.push(warmCoreTex, coolCoreTex, dwarfTex, starDotTex);

  for (const spec of LOCAL_GROUP_SPECS) {
    const node = new T.Group();
    node.name = spec.name;
    node.position.set(spec.x, spec.y, spec.z);

    if (spec.kind === 'spiral') {
      const tex = makeSpiralTexture(spec, lean);
      disposables.push(tex);
      const geo = new T.PlaneGeometry(spec.radius * 2, spec.radius * 2);
      const mat = new T.MeshBasicMaterial({
        name: `${spec.short} disc`,
        map: tex,
        transparent: true,
        opacity: 0.94,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      const disc = new T.Mesh(geo, mat);
      disc.rotation.set(spec.tilt[0], spec.tilt[1], spec.tilt[2]);
      disc.frustumCulled = false;
      node.add(disc);
      disposables.push(geo, mat);
      fadeMats.push({ mat, base: 1.0 });

      // Compact luminous bulge sprite so tilted spiral arms & dust lanes stay prominent
      const bMat = new T.SpriteMaterial({
        map: spec.id === 'M31' ? warmCoreTex : coolCoreTex,
        transparent: true,
        opacity: spec.id === 'M31' ? 0.62 : 0.48,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      const bulge = new T.Sprite(bMat);
      bulge.scale.setScalar(spec.radius * (spec.id === 'M31' ? 0.56 : 0.48));
      bulge.frustumCulled = false;
      node.add(bulge);
      disposables.push(bMat);
      fadeMats.push({ mat: bMat, base: spec.id === 'M31' ? 0.62 : 0.48 });

      // Companion dwarf ellipticals (M32 & M110 for Andromeda)
      if (spec.companions) {
        for (const c of spec.companions) {
          const cMat = new T.SpriteMaterial({
            map: warmCoreTex,
            color: new T.Color(c.tint.startsWith('rgba(255') ? '#ffe8c4' : '#ece4d6'),
            transparent: true,
            opacity: 0.64,
            depthWrite: false,
            blending: T.AdditiveBlending
          });
          const sp = new T.Sprite(cMat);
          sp.position.set(c.offset[0] * spec.radius, c.offset[1] * spec.radius, c.offset[2] * spec.radius);
          sp.scale.set(c.size * spec.radius * 0.48, c.size * spec.radius * 0.34, 1);
          sp.frustumCulled = false;
          node.add(sp);
          disposables.push(cMat);
          fadeMats.push({ mat: cMat, base: 0.64 });
        }
      }
    } else if (spec.kind === 'irregular') {
      const isLmc = spec.id === 'LMC';
      const tex = isLmc ? makeLmcTexture(lean) : makeSmcTexture(lean);
      disposables.push(tex);
      const rig = new T.Group();
      rig.name = `${spec.short} oriented disc`;
      const lmcSpec = LOCAL_GROUP_SPECS[0];
      const smcSpec = LOCAL_GROUP_SPECS[1];
      if (isLmc) {
        // Tilt the LMC plane to Gaia's ~34.7 deg inclination relative to the Sun's line of sight
        const toSun = new T.Vector3(0.53 - spec.x, 0.0013 - spec.y, -spec.z).normalize();
        const refUp = new T.Vector3(0, 1, 0);
        const east = new T.Vector3().crossVectors(refUp, toSun).normalize();
        const north = new T.Vector3().crossVectors(toSun, east).normalize();
        const inc = (34.7 * Math.PI) / 180;
        const normal = toSun.clone().multiplyScalar(Math.cos(inc))
          .addScaledVector(north, Math.sin(inc) * 0.72)
          .addScaledVector(east, Math.sin(inc) * 0.69)
          .normalize();
        const xAxis = new T.Vector3().crossVectors(north, normal).normalize();
        const yAxis = new T.Vector3().crossVectors(normal, xAxis).normalize();
        const basis = new T.Matrix4().makeBasis(xAxis, yAxis, normal);
        rig.quaternion.setFromRotationMatrix(basis);
      } else {
        // Orient SMC local +X directly toward the LMC so Shapley's eastern Wing points into the Magellanic Bridge
        const toLmc = new T.Vector3(lmcSpec.x - smcSpec.x, lmcSpec.y - smcSpec.y, lmcSpec.z - smcSpec.z).normalize();
        const toSun = new T.Vector3(0.53 - spec.x, 0.0013 - spec.y, -spec.z).normalize();
        const yAxis = new T.Vector3().crossVectors(toSun, toLmc).normalize();
        const zAxis = new T.Vector3().crossVectors(toLmc, yAxis).normalize();
        const basis = new T.Matrix4().makeBasis(toLmc, yAxis, zAxis);
        rig.quaternion.setFromRotationMatrix(basis);
      }

      const pGeo = new T.PlaneGeometry(spec.radius * 2.05, spec.radius * 2.05);
      const pMat = new T.MeshBasicMaterial({
        name: `${spec.short} Gaia-mapped disc`,
        map: tex,
        transparent: true,
        opacity: isLmc ? 0.92 : 0.86,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      const disc = new T.Mesh(pGeo, pMat);
      disc.frustumCulled = false;
      rig.add(disc);
      disposables.push(pGeo, pMat);
      fadeMats.push({ mat: pMat, base: isLmc ? 0.92 : 0.86 });

      const stars = makeMagellanicStarCloud(isLmc, spec.radius * 1.02, lean, starDotTex);
      rig.add(stars.pts);
      disposables.push(stars.geo, stars.mat);
      fadeMats.push({ mat: stars.mat, base: isLmc ? 0.78 : 0.70 });
      node.add(rig);
    } else {
      const dMat = new T.SpriteMaterial({
        name: `${spec.short} glow`,
        map: dwarfTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      const sp = new T.Sprite(dMat);
      sp.scale.set(spec.radius * 2.4, spec.radius * 1.5, 1);
      sp.frustumCulled = false;
      node.add(sp);
      disposables.push(dMat);
      fadeMats.push({ mat: dMat, base: 0.42 });
    }

    group.add(node);
  }

  // Delicate 3D Magellanic Bridge stellar tidal stream linking SMC's eastern Wing and the LMC
  const bridge = makeMagellanicBridge(LOCAL_GROUP_SPECS[0], LOCAL_GROUP_SPECS[1], lean, starDotTex);
  group.add(bridge.pts);
  disposables.push(bridge.geo, bridge.mat);
  fadeMats.push({ mat: bridge.mat, base: 0.52 });

  return {
    group,
    update(opacity) {
      const a = clamp(opacity, 0, 1);
      group.visible = a > 0.005;
      if (!group.visible) return;
      for (let i = 0; i < fadeMats.length; i++) {
        fadeMats[i].mat.opacity = fadeMats[i].base * a;
      }
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d?.dispose?.();
    }
  };
}
