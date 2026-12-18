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
    radius: 0.68,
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
    radius: 0.44,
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
    radius: 2.8,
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
  // Real 2D value-noise helper (eliminates synthetic sin*cos checkerboard grids in LMC/SMC!)
  const nGrid = new Float32Array(128 * 128);
  const nRnd = random(16309);
  for (let i = 0; i < nGrid.length; i++) nGrid[i] = nRnd();
  const vn = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = xi & 127, b = (xi + 1) & 127, c = (yi & 127) << 7, d = ((yi + 1) & 127) << 7;
    return (nGrid[c + a] * (1 - ux) + nGrid[c + b] * ux) * (1 - uy) + (nGrid[d + a] * (1 - ux) + nGrid[d + b] * ux) * uy;
  };
  for (let y = 0; y < sz; y++) {
    const dy = (y - half) / half; // -Y is north/top in canvas
    for (let x = 0; x < sz; x++) {
      const dx = (x - half) / half;
      const r = Math.hypot(dx, dy);
      if (r >= 0.99) continue;

      // Multi-scale domain-warped organic fBm star-cloud texture (matches ESA Gaia velvety smoky LMC)
      const wx0 = (vn(dx * 5.2 + 11, dy * 5.2 + 7) - 0.5) * 0.14;
      const wy0 = (vn(dx * 5.2 - 19, dy * 5.2 + 23) - 0.5) * 0.14;
      const u = dx + wx0, v = dy + wy0;
      const n1 = vn(u * 6.5 + 31, v * 6.5 + 17);
      const n2 = vn(u * 14.0 - 13, v * 14.0 + 41);
      const n3 = vn(u * 30.0 + 53, v * 30.0 - 29);
      const n4 = vn(dx * 68.0 + 7, dy * 68.0 - 11);
      const clump = 0.44 + 0.24 * n1 + 0.20 * n2 + 0.18 * n3 + 0.14 * n4;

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

      // Delicate filamentous russet-brown dust streak hugging the northern flank of the bar (ESA Gaia LMC)
      const dustN = 0.45 * n2 + 0.35 * n3 + 0.20 * n4;
      const dustBand = Math.exp(-(bx * bx) / (0.29 * 0.29) - Math.pow((by + 0.048 + 0.022 * (n1 - 0.5) * 2.0) / 0.026, 2)) * clamp((dustN - 0.28) * 1.9, 0, 1);
      const dustWisp = Math.exp(-(bx * bx) / (0.38 * 0.38) - Math.pow((by - 0.062) / 0.040, 2)) * 0.32 * clamp((n3 - 0.35) * 1.8, 0, 1);
      const dustAmt = clamp(dustBand * 0.78 + dustWisp * 0.52, 0, 0.84);

      // Restrained velvety ESA smoky-ivory & pale-slate-blue palette with crisp dust darkening
      const grain = 0.86 + 0.28 * n4;
      const warmPop = (bar * 0.96 + innerDisc * 0.38 + halo * 0.16) * grain;
      const bluePop = (innerDisc * 0.20 + halo * 0.44 + armMain * 0.68 + armSpur * 0.58) * grain;
      const dustR = 1.0 - dustAmt * 0.44;
      const dustG = 1.0 - dustAmt * 0.66;
      const dustB = 1.0 - dustAmt * 0.80;

      const R = (warmPop * 212 + bluePop * 108) * dustR;
      const G = (warmPop * 198 + bluePop * 130) * dustG;
      const B = (warmPop * 178 + bluePop * 172) * dustB;
      const a = clamp((warmPop * 0.84 + bluePop * 0.66) * (1 - clamp((r - 0.72) / 0.27, 0, 1)), 0, 0.90);
      const o = (y * sz + x) * 4;
      img.data[o]     = clamp(Math.round(R), 0, 255);
      img.data[o + 1] = clamp(Math.round(G), 0, 255);
      img.data[o + 2] = clamp(Math.round(B), 0, 255);
      img.data[o + 3] = clamp(Math.round(a * 255), 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle fine micro-star-clusters & tiny delicate H II wisps (NO big blurry pink/blue polka-dot bubbles!)
  const knots = lean ? 70 : 180;
  for (let i = 0; i < knots; i++) {
    let nx, ny;
    if (i < knots * 0.34) {
      const ang = -0.25 + Math.pow(rnd(), 0.85) * 4.0;
      const t = clamp((ang + 0.30) / 4.05, 0, 1);
      const rr = (0.18 + 0.28 * Math.pow(t, 0.85)) + (rnd() + rnd() - 1) * 0.11;
      nx = Math.cos(ang) * rr;
      ny = -0.01 - Math.sin(ang) * rr;
    } else if (i < knots * 0.78) {
      const u = (rnd() + rnd() - 1) * 0.38;
      const v = (rnd() + rnd() - 1) * 0.095;
      nx = -0.03 + u * cosB + v * sinB;
      ny = 0.07 - u * sinB + v * cosB;
    } else {
      const a = rnd() * Math.PI * 2;
      const rr = Math.pow(rnd(), 0.78) * 0.50;
      nx = Math.cos(a) * rr * 0.98;
      ny = Math.sin(a) * rr * 0.84;
    }
    const px = half + nx * half;
    const py = half + ny * half;
    const rad = (0.003 + Math.pow(rnd(), 2.2) * 0.013) * sz;
    const isHii = rnd() < 0.08;
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, isHii ? 'rgba(204,112,142,0.22)' : 'rgba(196,210,236,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tarantula Nebula (30 Doradus): compact jewel-like dusty rose-magenta H II knot + tiny R136 core
  const tx = half + 0.22 * half;
  const ty = half - 0.03 * half;
  const tgOuter = ctx.createRadialGradient(tx, ty, 0, tx, ty, sz * 0.028);
  tgOuter.addColorStop(0.0, 'rgba(218,122,156,0.58)');
  tgOuter.addColorStop(0.42, 'rgba(178,76,118,0.22)');
  tgOuter.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = tgOuter;
  ctx.beginPath();
  ctx.arc(tx, ty, sz * 0.028, 0, Math.PI * 2);
  ctx.fill();
  const tgCore = ctx.createRadialGradient(tx, ty, 0, tx, ty, sz * 0.009);
  tgCore.addColorStop(0.0, 'rgba(218,236,252,0.82)');
  tgCore.addColorStop(0.55, 'rgba(224,172,194,0.38)');
  tgCore.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = tgCore;
  ctx.beginPath();
  ctx.arc(tx, ty, sz * 0.009, 0, Math.PI * 2);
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

      const warmPop = bar * 0.80 + halo * 0.34;
      const bluePop = wing * 0.62 + bar * 0.24 + halo * 0.48;

      const R = warmPop * 214 + bluePop * 118;
      const G = warmPop * 202 + bluePop * 148;
      const B = warmPop * 184 + bluePop * 198;
      const a = clamp((warmPop * 0.78 + bluePop * 0.68) * (1 - clamp((r - 0.76) / 0.23, 0, 1)), 0, 0.86);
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
    const rad = (0.003 + Math.pow(rnd(), 2.2) * 0.012) * sz;
    const isHii = rnd() < 0.06;
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, isHii ? 'rgba(204,114,146,0.20)' : 'rgba(188,208,236,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // NGC 346: compact H II star-forming region in the NE main bar of the SMC
  const nx346 = half + (-0.02) * half;
  const ny346 = half + (-0.12) * half;
  const ng = ctx.createRadialGradient(nx346, ny346, 0, nx346, ny346, sz * 0.024);
  ng.addColorStop(0.0, 'rgba(216,236,252,0.72)');
  ng.addColorStop(0.40, 'rgba(204,112,148,0.28)');
  ng.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = ng;
  ctx.beginPath();
  ctx.arc(nx346, ny346, sz * 0.024, 0, Math.PI * 2);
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
  const count = lean ? (isLmc ? 950 : 520) : (isLmc ? 3200 : 1800);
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
    size: radius * (isLmc ? 0.015 : 0.019),
    sizeAttenuation: true,
    map: dotTex,
    alphaTest: 0.02,
    vertexColors: true,
    transparent: true,
    opacity: isLmc ? 0.44 : 0.40, // additive: 3200/1800 overlapping dots must not clip the bar to white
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
  const depthNodes = [];

  const warmCoreTex = makeGlowSpriteTexture('rgba(255,244,222,0.92)', 'rgba(232,206,164,0.22)');
  const coolCoreTex = makeGlowSpriteTexture('rgba(226,238,255,0.78)', 'rgba(156,184,232,0.18)');
  const dwarfTex = makeGlowSpriteTexture('rgba(244,230,206,0.46)', 'rgba(186,168,148,0.12)');
  const starDotTex = makeGlowSpriteTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0.14)');
  const mcHaloTex = makeGlowSpriteTexture('rgba(196,204,224,0.22)', 'rgba(132,148,184,0.06)');
  disposables.push(warmCoreTex, coolCoreTex, dwarfTex, starDotTex, mcHaloTex);

  // Additive disc gain: below 1.0 so M31's inclined disc (i = 77 deg) keeps its dust lanes and
  // arm contrast instead of clipping to a white smear under ACES at Local Group distances.
  const SPIRAL_DISC_GAIN = 0.74;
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
        opacity: SPIRAL_DISC_GAIN,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      const disc = new T.Mesh(geo, mat);
      disc.rotation.set(spec.tilt[0], spec.tilt[1], spec.tilt[2]);
      disc.frustumCulled = false;
      node.add(disc);
      disposables.push(geo, mat);
      fadeMats.push({ mat, base: SPIRAL_DISC_GAIN });

      // Compact luminous bulge sprite so tilted spiral arms & dust lanes stay prominent
      const bMat = new T.SpriteMaterial({
        map: spec.id === 'M31' ? warmCoreTex : coolCoreTex,
        transparent: true,
        opacity: spec.id === 'M31' ? 0.42 : 0.36,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      const bulge = new T.Sprite(bMat);
      bulge.scale.setScalar(spec.radius * (spec.id === 'M31' ? 0.56 : 0.48));
      bulge.frustumCulled = false;
      node.add(bulge);
      disposables.push(bMat);
      fadeMats.push({ mat: bMat, base: spec.id === 'M31' ? 0.42 : 0.36 });

      // Companion dwarf ellipticals (M32 & M110 for Andromeda)
      if (spec.companions) {
        for (const c of spec.companions) {
          const cMat = new T.SpriteMaterial({
            map: warmCoreTex,
            color: new T.Color(c.tint.startsWith('rgba(255') ? '#ffe8c4' : '#ece4d6'),
            transparent: true,
            opacity: 0.50,
            depthWrite: false,
            blending: T.AdditiveBlending
          });
          const sp = new T.Sprite(cMat);
          sp.position.set(c.offset[0] * spec.radius, c.offset[1] * spec.radius, c.offset[2] * spec.radius);
          sp.scale.set(c.size * spec.radius * 0.48, c.size * spec.radius * 0.34, 1);
          sp.frustumCulled = false;
          node.add(sp);
          disposables.push(cMat);
          fadeMats.push({ mat: cMat, base: 0.50 });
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

      // Layered soft volumetric cloud slices using NormalBlending so russet dust lanes truly darken
      // (matching ESA's smoky LMC/SMC look instead of blown-out flat additive white cards!).
      const pGeo = new T.PlaneGeometry(spec.radius * 2.05, spec.radius * 2.05);
      disposables.push(pGeo);
      const slices = isLmc
        ? [
            { z: 0, rx: 0, ry: 0, sc: 1.0, op: 0.88, blend: T.NormalBlending },
            { z: -spec.radius * 0.045, rx: 0.09, ry: -0.06, sc: 0.96, op: 0.34, blend: T.NormalBlending },
            { z: spec.radius * 0.045, rx: -0.09, ry: 0.07, sc: 0.96, op: 0.34, blend: T.NormalBlending }
          ]
        : [
            { z: 0, rx: 0, ry: 0, sc: 1.0, op: 0.82, blend: T.NormalBlending },
            { z: 0, rx: 0.42, ry: 0.14, sc: 0.92, op: 0.42, blend: T.NormalBlending },
            { z: 0, rx: -0.38, ry: -0.18, sc: 0.90, op: 0.36, blend: T.NormalBlending }
          ];
      for (let si = 0; si < slices.length; si++) {
        const sl = slices[si];
        const pMat = new T.MeshBasicMaterial({
          name: `${spec.short} Gaia-mapped slice ${si}`,
          map: tex,
          transparent: true,
          opacity: sl.op,
          side: T.DoubleSide,
          depthWrite: false,
          blending: sl.blend
        });
        const disc = new T.Mesh(pGeo, pMat);
        disc.position.z = sl.z;
        disc.rotation.set(sl.rx, sl.ry, 0);
        disc.scale.setScalar(sl.sc);
        disc.frustumCulled = false;
        rig.add(disc);
        disposables.push(pMat);
        fadeMats.push({ mat: pMat, base: sl.op });
      }
      // Wide gossamer outer tidal mist sprite (view-independent softness even edge-on)
      const hMat = new T.SpriteMaterial({
        name: `${spec.short} tidal mist`,
        map: mcHaloTex,
        transparent: true,
        opacity: isLmc ? 0.30 : 0.24,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      const hSp = new T.Sprite(hMat);
      hSp.scale.setScalar(spec.radius * (isLmc ? 2.55 : 2.35));
      hSp.frustumCulled = false;
      rig.add(hSp);
      disposables.push(hMat);
      fadeMats.push({ mat: hMat, base: isLmc ? 0.30 : 0.24 });

      const stars = makeMagellanicStarCloud(isLmc, spec.radius * 1.02, lean, starDotTex);
      rig.add(stars.pts);
      disposables.push(stars.geo, stars.mat);
      fadeMats.push({ mat: stars.mat, base: isLmc ? 0.44 : 0.40 });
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

    const renderObjs = [];
    const nodeMats = [];
    node.traverse(o => {
      if (o.isMesh || o.isSprite || o.isPoints) {
        renderObjs.push(o);
        const fm = fadeMats.find(x => x.mat === o.material);
        if (fm) nodeMats.push(fm);
      }
    });
    depthNodes.push({ x: spec.x, y: spec.y, z: spec.z, r: spec.radius || 0.5, objs: renderObjs, mats: nodeMats });
    group.add(node);
  }

  // Delicate 3D Magellanic Bridge stellar tidal stream linking SMC's eastern Wing and the LMC
  const bridge = makeMagellanicBridge(LOCAL_GROUP_SPECS[0], LOCAL_GROUP_SPECS[1], lean, starDotTex);
  group.add(bridge.pts);
  disposables.push(bridge.geo, bridge.mat);
  fadeMats.push({ mat: bridge.mat, base: 0.52 });

  return {
    group,
    update(opacity, camX, camY, camZ, camDistGC) {
      const a = clamp(opacity, 0, 1);
      group.visible = a > 0.005;
      if (!group.visible) return;
      for (let i = 0; i < fadeMats.length; i++) {
        fadeMats[i].mat.opacity = fadeMats[i].base * a;
      }
      // Attenuate neighbor galaxies smoothly when they lie BEHIND the Milky Way disc
      // (since galaxy-warped.js renders in the opaque farDepth pass before transparent objects).
      if (Number.isFinite(camDistGC)) {
        for (let i = 0; i < depthNodes.length; i++) {
          const dn = depthNodes[i];
          const dx = dn.x - camX, dy = dn.y - camY, dz = dn.z - camZ;
          const d = Math.hypot(dx, dy, dz);
          let occ = 1.0;
          if (d > camDistGC && camDistGC < 24 && Math.abs(dy) > 0.001) {
            const tHit = -camY / dy;
            if (tHit > 0.04 && tHit < 0.96) {
              const hx = camX + dx * tHit;
              const hz = camZ + dz * tHit;
              const rHit = Math.hypot(hx, hz);
              if (rHit < 1.14) {
                const discBlock = 1.0 - clamp((rHit - 0.62) / (1.14 - 0.62), 0, 1);
                occ = 1.0 - 0.96 * discBlock;
              }
            }
          } else if (d > camDistGC && camDistGC < 24) {
            // Grazing edge-on behind Milky Way
            const projT = (-camX * dx - camY * dy - camZ * dz) / Math.max(1e-5, d * d);
            if (projT > 0.05 && projT < 0.95) {
              const bx = camX + dx * projT, by = camY + dy * projT, bz = camZ + dz * projT;
              const rXZ = Math.hypot(bx, bz);
              if (rXZ < 1.05 && Math.abs(by) < 0.16) occ = 0.08;
            }
          }
          if (occ < 0.999) {
            for (let j = 0; j < dn.mats.length; j++) dn.mats[j].mat.opacity = dn.mats[j].base * a * occ;
          }
        }
      }
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d?.dispose?.();
    }
  };
}
