// ESA Gaia Mission Tribute: verified 23 ESA Member States (incl. Slovenia, Jan 2025),
// crisp offline inline SVG flags, 3D sunlit-Europe globe beacons + geodesic hub arcs,
// and the editorial Tribute card HTML for Act 2B.
//
// Published ESA mission context (kept separate from the Zenodo dip candidate catalogue):
// - 23 full ESA Member States (Slovenia became the 23rd on 1 January 2025); 9 core DPAC data-processing states
// - ~450-500 DPAC scientists, software engineers & specialists (100+ institutes, ~20 participating countries)
// - 6 European data processing centres
// - ~50 companies across 15 European states (prime: Astrium / Airbus Defence and Space); 2,500-3,000 total mission contributors
// - 1,500 contributor names uploaded to Gaia's onboard memory before 2025 retirement (ESA DR4 broadcast, 2 Dec 2026)
// - Timeline: 1993 proposed -> 2000 selected -> 19 Dec 2013 launch -> 15 Jan 2025 final scan -> DR4

import * as T from 'three';
import { clamp } from '/saltkit/engine/math.js';
import { SITE } from './config.js';
import { optionalAsset, plainMap, twice } from './optional-asset.js';

const DEG2RAD = Math.PI / 180;

// All 23 full ESA Member States (alphabetical by English name).
// Coordinates mark real national capitals / primary geographic centroids.
export const ESA_MEMBERS = [
  { code: 'AT', name: 'Austria',        lat: 48.21, lon: 16.37 },
  { code: 'BE', name: 'Belgium',        lat: 50.85, lon:  4.35 },
  { code: 'CZ', name: 'Czechia',        lat: 50.08, lon: 14.44 },
  { code: 'DK', name: 'Denmark',        lat: 55.68, lon: 12.57 },
  { code: 'EE', name: 'Estonia',        lat: 59.44, lon: 24.75 },
  { code: 'FI', name: 'Finland',        lat: 60.17, lon: 24.94 },
  { code: 'FR', name: 'France',         lat: 48.86, lon:  2.35, hub: 'Toulouse · CNES / Airbus' },
  { code: 'DE', name: 'Germany',        lat: 51.10, lon: 10.45, hub: 'ESOC Darmstadt' },
  { code: 'GR', name: 'Greece',         lat: 37.98, lon: 23.73 },
  { code: 'HU', name: 'Hungary',        lat: 47.50, lon: 19.04 },
  { code: 'IE', name: 'Ireland',        lat: 53.35, lon: -6.26 },
  { code: 'IT', name: 'Italy',          lat: 41.90, lon: 12.50, hub: 'Turin · DPCT' },
  { code: 'LU', name: 'Luxembourg',     lat: 49.61, lon:  6.13 },
  { code: 'NL', name: 'Netherlands',    lat: 52.24, lon:  4.44, hub: 'ESTEC Noordwijk' },
  { code: 'NO', name: 'Norway',         lat: 59.91, lon: 10.75 },
  { code: 'PL', name: 'Poland',         lat: 52.23, lon: 21.01 },
  { code: 'PT', name: 'Portugal',       lat: 38.72, lon: -9.14 },
  { code: 'RO', name: 'Romania',        lat: 44.43, lon: 26.10 },
  { code: 'SI', name: 'Slovenia',       lat: 46.06, lon: 14.51, joined: '2025' },
  { code: 'ES', name: 'Spain',          lat: 40.42, lon: -3.70, hub: 'ESAC Madrid · BCN' },
  { code: 'SE', name: 'Sweden',         lat: 59.33, lon: 18.07 },
  { code: 'CH', name: 'Switzerland',    lat: 46.95, lon:  7.45, hub: 'Geneva · DPDC' },
  { code: 'GB', name: 'United Kingdom', lat: 51.51, lon: -0.13, hub: 'Cambridge · DPCI' }
];

// Core ESA & Gaia DPAC European operations / processing hubs (real centres).
export const GAIA_HUBS = [
  { id: 'ESAC',  label: 'ESAC',      lat: 40.44, lon: -3.95 }, // Madrid (SOC)
  { id: 'ESOC',  label: 'ESOC',      lat: 49.87, lon:  8.65 }, // Darmstadt (MOC)
  { id: 'ESTEC', label: 'ESTEC',     lat: 52.24, lon:  4.44 }, // Noordwijk
  { id: 'TLSE',  label: 'Toulouse',  lat: 43.60, lon:  1.44 }, // CNES DPCC / Airbus
  { id: 'CAMB',  label: 'Cambridge', lat: 52.21, lon:  0.09 }, // IoA DPCI
  { id: 'GVA',   label: 'Geneva',    lat: 46.20, lon:  6.14 }, // DPDC
  { id: 'TRN',   label: 'Turin',     lat: 45.07, lon:  7.69 }, // DPCT
  { id: 'BCN',   label: 'Barcelona', lat: 41.39, lon:  2.17 }  // DPCB
];

const HUB_LINKS = [
  ['ESOC', 'ESAC'],
  ['ESOC', 'ESTEC'],
  ['ESOC', 'TLSE'],
  ['ESOC', 'CAMB'],
  ['ESOC', 'GVA'],
  ['ESOC', 'TRN'],
  ['ESAC', 'TLSE'],
  ['ESAC', 'BCN'],
  ['TLSE', 'GVA'],
  ['TLSE', 'BCN'],
  ['GVA', 'TRN'],
  ['ESTEC', 'CAMB']
];

// Matches saltkit/engine/globe.js globeFrame() exact unit-sphere convention:
// up = (cos(phi)*cos(lam), sin(phi), -cos(phi)*sin(lam))
export function latLonToGlobeVec(latDeg, lonDeg, radius = 1.0, out = new T.Vector3()) {
  const phi = latDeg * DEG2RAD;
  const lam = lonDeg * DEG2RAD;
  const c = Math.cos(phi);
  return out.set(
    c * Math.cos(lam) * radius,
    Math.sin(phi) * radius,
    -c * Math.sin(lam) * radius
  );
}

// Crisp offline 18x12 inline SVG flags for all 23 full ESA Member States.
export function flagSvg(code) {
  let body = '';
  switch (code) {
    case 'AT':
      body = '<rect width="18" height="12" fill="#c8102e"/><rect y="4" width="18" height="4" fill="#fff"/>';
      break;
    case 'BE':
      body = '<rect width="6" height="12" fill="#141414"/><rect x="6" width="6" height="12" fill="#fdda24"/><rect x="12" width="6" height="12" fill="#ef3340"/>';
      break;
    case 'CZ':
      body = '<rect width="18" height="6" fill="#fff"/><rect y="6" width="18" height="6" fill="#d7141a"/><polygon points="0,0 9,6 0,12" fill="#11457e"/>';
      break;
    case 'DK':
      body = '<rect width="18" height="12" fill="#c60c30"/><rect x="5" width="2.2" height="12" fill="#fff"/><rect y="4.9" width="18" height="2.2" fill="#fff"/>';
      break;
    case 'EE':
      body = '<rect width="18" height="4" fill="#0072ce"/><rect y="4" width="18" height="4" fill="#141414"/><rect y="8" width="18" height="4" fill="#fff"/>';
      break;
    case 'FI':
      body = '<rect width="18" height="12" fill="#fff"/><rect x="5" width="2.8" height="12" fill="#003580"/><rect y="4.6" width="18" height="2.8" fill="#003580"/>';
      break;
    case 'FR':
      body = '<rect width="6" height="12" fill="#002395"/><rect x="6" width="6" height="12" fill="#fff"/><rect x="12" width="6" height="12" fill="#ed2939"/>';
      break;
    case 'DE':
      body = '<rect width="18" height="4" fill="#141414"/><rect y="4" width="18" height="4" fill="#dd0000"/><rect y="8" width="18" height="4" fill="#ffce00"/>';
      break;
    case 'GR':
      body = '<rect width="18" height="12" fill="#0d5eaf"/>'
        + '<rect y="1.33" width="18" height="1.33" fill="#fff"/><rect y="4" width="18" height="1.33" fill="#fff"/>'
        + '<rect y="6.67" width="18" height="1.33" fill="#fff"/><rect y="9.33" width="18" height="1.33" fill="#fff"/>'
        + '<rect width="6.7" height="6.67" fill="#0d5eaf"/>'
        + '<rect x="2.65" width="1.4" height="6.67" fill="#fff"/><rect y="2.65" width="6.7" height="1.4" fill="#fff"/>';
      break;
    case 'HU':
      body = '<rect width="18" height="4" fill="#cd2a3e"/><rect y="4" width="18" height="4" fill="#fff"/><rect y="8" width="18" height="4" fill="#436f4d"/>';
      break;
    case 'IE':
      body = '<rect width="6" height="12" fill="#169b62"/><rect x="6" width="6" height="12" fill="#fff"/><rect x="12" width="6" height="12" fill="#ff883e"/>';
      break;
    case 'IT':
      body = '<rect width="6" height="12" fill="#009246"/><rect x="6" width="6" height="12" fill="#fff"/><rect x="12" width="6" height="12" fill="#ce2b37"/>';
      break;
    case 'LU':
      body = '<rect width="18" height="4" fill="#ed2939"/><rect y="4" width="18" height="4" fill="#fff"/><rect y="8" width="18" height="4" fill="#00a1de"/>';
      break;
    case 'NL':
      body = '<rect width="18" height="4" fill="#ae1c28"/><rect y="4" width="18" height="4" fill="#fff"/><rect y="8" width="18" height="4" fill="#21468b"/>';
      break;
    case 'NO':
      body = '<rect width="18" height="12" fill="#ba0c2f"/>'
        + '<rect x="4.5" width="3.4" height="12" fill="#fff"/><rect y="4.3" width="18" height="3.4" fill="#fff"/>'
        + '<rect x="5.3" width="1.8" height="12" fill="#00205b"/><rect y="5.1" width="18" height="1.8" fill="#00205b"/>';
      break;
    case 'PL':
      body = '<rect width="18" height="6" fill="#fff"/><rect y="6" width="18" height="6" fill="#dc143c"/>';
      break;
    case 'PT':
      body = '<rect width="7.2" height="12" fill="#006600"/><rect x="7.2" width="10.8" height="12" fill="#e60000"/>'
        + '<circle cx="7.2" cy="6" r="2.2" fill="#ffcc00"/><rect x="6.2" y="4.9" width="2" height="2.2" rx="0.5" fill="#d40000"/>'
        + '<rect x="6.6" y="5.3" width="1.2" height="1.4" fill="#fff"/>';
      break;
    case 'RO':
      body = '<rect width="6" height="12" fill="#002b7f"/><rect x="6" width="6" height="12" fill="#fcd116"/><rect x="12" width="6" height="12" fill="#ce1126"/>';
      break;
    case 'SI':
      body = '<rect width="18" height="4" fill="#fff"/><rect y="4" width="18" height="4" fill="#005da4"/><rect y="8" width="18" height="4" fill="#ed1c24"/>'
        + '<path d="M3.2 2.4h2.8v2.2c0 1-.8 1.6-1.4 1.9-.6-.3-1.4-.9-1.4-1.9z" fill="#005da4" stroke="#ed1c24" stroke-width="0.45"/>'
        + '<polygon points="3.7,5.2 4.6,3.7 5.5,5.2" fill="#fff"/>';
      break;
    case 'ES':
      body = '<rect width="18" height="3" fill="#aa151b"/><rect y="3" width="18" height="6" fill="#f1bf00"/><rect y="9" width="18" height="3" fill="#aa151b"/>'
        + '<rect x="4.5" y="4.4" width="2.2" height="3.2" rx="0.4" fill="#aa151b"/><rect x="5.1" y="5" width="1" height="1.8" fill="#f1bf00"/>';
      break;
    case 'SE':
      body = '<rect width="18" height="12" fill="#006aa7"/><rect x="5" width="2.6" height="12" fill="#fecc00"/><rect y="4.7" width="18" height="2.6" fill="#fecc00"/>';
      break;
    case 'CH':
      body = '<rect width="18" height="12" fill="#d52b1e"/><rect x="7.6" y="2.4" width="2.8" height="7.2" fill="#fff"/><rect x="5.4" y="4.6" width="7.2" height="2.8" fill="#fff"/>';
      break;
    case 'GB':
      body = '<rect width="18" height="12" fill="#012169"/>'
        + '<path d="M0,0 L18,12 M18,0 L0,12" stroke="#fff" stroke-width="2.4"/>'
        + '<path d="M0,0 L18,12 M18,0 L0,12" stroke="#c8102e" stroke-width="1.0"/>'
        + '<path d="M9,0 V12 M0,6 H18" stroke="#fff" stroke-width="3.6"/>'
        + '<path d="M9,0 V12 M0,6 H18" stroke="#c8102e" stroke-width="2.1"/>';
      break;
    default:
      body = '<rect width="18" height="12" fill="#003399"/>';
  }
  return `<svg class="esa-flag" viewBox="0 0 18 12" aria-hidden="true">${body}</svg>`;
}

// 3D Europe overlay group attached directly as a child of Globe (radius = 1.0).
// Rotates in exact pixel lock with the rotating Earth texture.
export function buildEuropeOverlay() {
  const group = new T.Group();
  group.name = 'ESA Europe Tribute Overlay';
  group.visible = false;

  const disposables = [];
  const _n = new T.Vector3();
  const _z = new T.Vector3(0, 0, 1);
  const _q = new T.Quaternion();
  const _m = new T.Matrix4();
  const _s = new T.Vector3();

  // 0. Crisp spherical-patch overlay of all 23 ESA Member State borders (Natural Earth 50m, public domain).
  // Rendered onto an anti-aliased offscreen canvas mapped via exact latLonToGlobeVec() so borders never sink
  // into the curved Earth and glow cleanly without WebGL's 1 px lineWidth cap.
  const HUB_CODES = new Set(ESA_MEMBERS.filter(m => m.hub).map(m => m.code));
  const LON0 = -12, LON1 = 34, LAT0 = 34, LAT1 = 72;
  const NX = 48, NY = 40;
  const patchPos = new Float32Array((NX + 1) * (NY + 1) * 3);
  const patchUv = new Float32Array((NX + 1) * (NY + 1) * 2);
  const patchIdx = [];
  const _pv = new T.Vector3();
  for (let iy = 0; iy <= NY; iy++) {
    const v = iy / NY;
    const lat = LAT0 + v * (LAT1 - LAT0);
    for (let ix = 0; ix <= NX; ix++) {
      const u = ix / NX;
      const lon = LON0 + u * (LON1 - LON0);
      const k = iy * (NX + 1) + ix;
      latLonToGlobeVec(lat, lon, 1.0030, _pv);
      patchPos[k * 3] = _pv.x;
      patchPos[k * 3 + 1] = _pv.y;
      patchPos[k * 3 + 2] = _pv.z;
      patchUv[k * 2] = u;
      patchUv[k * 2 + 1] = v;
    }
  }
  for (let iy = 0; iy < NY; iy++) {
    for (let ix = 0; ix < NX; ix++) {
      const a = iy * (NX + 1) + ix;
      const b = a + 1;
      const c = a + (NX + 1);
      const d = c + 1;
      patchIdx.push(a, b, d, a, d, c);
    }
  }
  const patchGeo = new T.BufferGeometry();
  patchGeo.setAttribute('position', new T.BufferAttribute(patchPos, 3));
  patchGeo.setAttribute('uv', new T.BufferAttribute(patchUv, 2));
  // The renderer never asks for this ball, but the proof line does: how large the map is in the picture.
  patchGeo.computeBoundingSphere();
  patchGeo.setIndex(patchIdx);
  const patchMat = new T.MeshBasicMaterial({
    name: 'ESA 23 Member Borders',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: true,
    side: T.FrontSide,
    toneMapped: false
  });
  const patchMesh = new T.Mesh(patchGeo, patchMat);
  patchMesh.name = 'ESA Europe Borders Patch';
  patchMesh.renderOrder = -92;
  patchMesh.frustumCulled = false;
  patchMesh.userData.still = true;
  patchMesh.visible = false;
  group.add(patchMesh);
  disposables.push(patchGeo, patchMat);
  // The shader reads a map from the start, so the late borders link no second program.
  patchMat.map = plainMap('#000000', disposables);
  let bordersReady = false;
  // Without the borders, beacons and arcs still display cleanly.
  const borders = optionalAsset({
    request: twice(async signal => {
      const response = await fetch(`${SITE.dataRoot || './data/'}esa-borders.json`, { signal });
      if (!response.ok) throw Error('Borders fetch ' + response.status);
      return response.json();
    }),
    use(data) {
      if (typeof document === 'undefined') return;
      const W = 1280, H = 960;
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      g.lineJoin = 'round';
      g.lineCap = 'round';
      const traceCountry = rings => {
        g.beginPath();
        for (const flat of rings) {
          for (let i = 0; i < flat.length; i += 2) {
            const x = ((flat[i] - LON0) / (LON1 - LON0)) * W;
            const y = ((LAT1 - flat[i + 1]) / (LAT1 - LAT0)) * H;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.closePath();
        }
      };
      // Pass 1: 16 non-hub ESA Member States (subtle sapphire fill + crisp ice-blue border)
      for (const [code, rings] of Object.entries(data)) {
        if (HUB_CODES.has(code) || !Array.isArray(rings)) continue;
        traceCountry(rings);
        g.fillStyle = 'rgba(98, 168, 240, 0.22)';
        g.fill();
        g.strokeStyle = 'rgba(182, 224, 255, 0.90)';
        g.lineWidth = 2.1;
        g.stroke();
      }
      // Pass 2: 7 core ESA / Gaia hub nations (warm translucent gold fill + glowing metallic gold border)
      for (const [code, rings] of Object.entries(data)) {
        if (!HUB_CODES.has(code) || !Array.isArray(rings)) continue;
        traceCountry(rings);
        g.fillStyle = 'rgba(246, 200, 88, 0.36)';
        g.fill();
        g.strokeStyle = 'rgba(255, 214, 108, 0.56)';
        g.lineWidth = 7.0;
        g.stroke();
        g.strokeStyle = 'rgba(255, 244, 198, 0.99)';
        g.lineWidth = 2.7;
        g.stroke();
      }
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      patchMat.map = tex;
      disposables.push(tex);
      bordersReady = true;
      if (dotMat.uniforms.uFade.value > 0.002) {
        patchMesh.visible = true;
        patchMat.opacity = dotMat.uniforms.uFade.value;
      }
    }
  });

  // 1. Soft glowing surface-aligned beacon discs for all 23 ESA Member States.
  const dotGeo = new T.PlaneGeometry(0.056, 0.056);
  const dotMat = new T.ShaderMaterial({
    name: 'ESA member beacon',
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: T.DoubleSide,
    blending: T.NormalBlending,
    uniforms: {
      uFade: { value: 0 },
      uTime: { value: 0 }
    },
    vertexShader: `
      attribute float aHub;
      attribute float aPhase;
      varying vec2 vUv;
      varying float vHub;
      varying float vPhase;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vHub = aHub;
        vPhase = aPhase;
        vec4 lp = instanceMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * lp;
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0)));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uFade;
      uniform float uTime;
      varying vec2 vUv;
      varying float vHub;
      varying float vPhase;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      float ringProfile(float offset) { return exp(-offset * offset); }
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float hemi = smoothstep(0.02, 0.24, dot(vWorldNorm, viewDir));
        float pulse = fract(uTime * 0.28 + vPhase);
        float ringR = mix(0.24, 0.92, pulse);
        float ring = ringProfile((r - ringR) / 0.075) * (1.0 - pulse) * (0.48 + 0.34 * vHub);
        float steadyRing = ringProfile((r - 0.36) / 0.065) * (0.65 + 0.25 * vHub);
        float core = exp(-r * r * (vHub > 0.5 ? 24.0 : 32.0));
        float halo = exp(-r * r * 5.2) * (0.34 + 0.22 * vHub);
        vec3 baseCol = mix(vec3(0.58, 0.80, 1.0), vec3(0.95, 0.80, 0.48), vHub);
        vec3 col = mix(baseCol, vec3(1.0, 0.98, 0.92), core * 0.85);
        float a = clamp(core + steadyRing * 0.72 + ring + halo, 0.0, 1.0) * hemi * uFade;
        if (a < 0.004) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });

  const count = ESA_MEMBERS.length;
  const beacons = new T.InstancedMesh(dotGeo, dotMat, count);
  beacons.name = 'ESA 23 Member Beacons';
  beacons.renderOrder = -80;
  beacons.frustumCulled = false;
  beacons.userData.still = true;

  const aHub = new Float32Array(count);
  const aPhase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const m = ESA_MEMBERS[i];
    latLonToGlobeVec(m.lat, m.lon, 1.0, _n);
    _q.setFromUnitVectors(_z, _n);
    const sc = m.hub ? 1.08 : 0.86;
    _s.set(sc, sc, sc);
    _m.compose(_n.clone().multiplyScalar(1.0055), _q, _s);
    beacons.setMatrixAt(i, _m);
    aHub[i] = m.hub ? 1.0 : 0.0;
    aPhase[i] = (i * 0.173) % 1.0;
  }
  beacons.instanceMatrix.needsUpdate = true;
  dotGeo.setAttribute('aHub', new T.InstancedBufferAttribute(aHub, 1));
  dotGeo.setAttribute('aPhase', new T.InstancedBufferAttribute(aPhase, 1));
  group.add(beacons);
  disposables.push(dotGeo, dotMat, beacons);

  // 2. Graceful curved elevated geodesic arcs linking the 8 core ESA/Gaia centres.
  const hubMap = new Map(GAIA_HUBS.map(h => [h.id, h]));
  const arcSegs = 44;
  const arcMats = [];
  for (let i = 0; i < HUB_LINKS.length; i++) {
    const a = hubMap.get(HUB_LINKS[i][0]);
    const b = hubMap.get(HUB_LINKS[i][1]);
    if (!a || !b) continue;
    const va = latLonToGlobeVec(a.lat, a.lon, 1.006);
    const vb = latLonToGlobeVec(b.lat, b.lon, 1.006);
    const chord = va.distanceTo(vb);
    const lift = clamp(0.014 + chord * 0.14, 0.016, 0.048);
    const mid = va.clone().add(vb).normalize().multiplyScalar(1.006 + lift);
    const curve = new T.QuadraticBezierCurve3(va, mid, vb);

    const pts = new Float32Array((arcSegs + 1) * 3);
    const ts = new Float32Array(arcSegs + 1);
    const p = new T.Vector3();
    for (let s = 0; s <= arcSegs; s++) {
      const f = s / arcSegs;
      curve.getPoint(f, p);
      pts[s * 3] = p.x;
      pts[s * 3 + 1] = p.y;
      pts[s * 3 + 2] = p.z;
      ts[s] = f;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pts, 3));
    geo.setAttribute('aT', new T.BufferAttribute(ts, 1));
    const mat = new T.ShaderMaterial({
      name: `Gaia hub arc ${i + 1}`,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: T.AdditiveBlending,
      uniforms: {
        uFade: { value: 0 },
        uTime: { value: 0 },
        uOffset: { value: (i * 0.21) % 1.0 }
      },
      vertexShader: `
        attribute float aT;
        varying float vT;
        void main() {
          vT = aT;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uFade;
        uniform float uTime;
        uniform float uOffset;
        varying float vT;
        void main() {
          float endFade = smoothstep(0.0, 0.12, vT) * smoothstep(-1.0, -0.88, -vT);
          float head = fract(uTime * 0.22 + uOffset);
          float d = abs(vT - head);
          d = min(d, 1.0 - d);
          float pulse = exp(-d * d * 88.0);
          vec3 col = mix(vec3(0.62, 0.84, 1.0), vec3(0.98, 0.86, 0.56), 0.58 + 0.42 * pulse);
          float a = (0.48 + 0.78 * pulse) * endFade * uFade;
          if (a < 0.004) discard;
          gl_FragColor = vec4(col * a, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    const line = new T.Line(geo, mat);
    line.name = `Gaia hub arc ${HUB_LINKS[i][0]}-${HUB_LINKS[i][1]}`;
    line.renderOrder = -85;
    line.frustumCulled = false;
    line.userData.still = true;
    group.add(line);
    arcMats.push(mat);
    disposables.push(geo, mat);
  }

  // Reusable projection temporaries
  const _wPos = new T.Vector3();
  const _wNorm = new T.Vector3();
  const _camPos = new T.Vector3();
  const _toCam = new T.Vector3();
  const _ndc = new T.Vector3();

  function projectPins(globeObj, camera, width, height) {
    if (!globeObj || !camera || width <= 0 || height <= 0) return [];
    globeObj.updateMatrixWorld();
    camera.getWorldPosition(_camPos);
    const out = [];
    for (let i = 0; i < ESA_MEMBERS.length; i++) {
      const m = ESA_MEMBERS[i];
      latLonToGlobeVec(m.lat, m.lon, 1.006, _wPos);
      _wNorm.copy(_wPos).normalize();
      _wPos.applyMatrix4(globeObj.matrixWorld);
      _wNorm.transformDirection(globeObj.matrixWorld);
      _toCam.subVectors(_camPos, _wPos).normalize();
      const dot = _wNorm.dot(_toCam);
      if (dot < 0.14) continue;
      _ndc.copy(_wPos).project(camera);
      if (_ndc.z < -1 || _ndc.z > 1) continue;
      const x = (_ndc.x * 0.5 + 0.5) * width;
      const y = (-_ndc.y * 0.5 + 0.5) * height;
      out.push({
        code: m.code,
        name: m.name,
        hub: !!m.hub,
        joined: m.joined || null,
        x,
        y,
        alpha: clamp((dot - 0.14) / 0.22, 0, 1)
      });
    }
    return out;
  }

  // Framing anchor: unit-sphere centroid of all ESA member pins, used by the director to keep
  // the whole member map inside narrow portrait frames (pins span Portugal to Finland).
  const _anchorLocal = new T.Vector3();
  for (let i = 0; i < ESA_MEMBERS.length; i++) {
    _anchorLocal.add(latLonToGlobeVec(ESA_MEMBERS[i].lat, ESA_MEMBERS[i].lon, 1.0, _wPos));
  }
  _anchorLocal.normalize();
  function anchorWorld(globeObj, out = new T.Vector3()) {
    if (!globeObj) return null;
    globeObj.updateMatrixWorld();
    return out.copy(_anchorLocal).applyMatrix4(globeObj.matrixWorld);
  }

  return {
    group,
    borders,
    set(fade, time) {
      const f = clamp(fade, 0, 1);
      group.visible = f > 0.002;
      patchMesh.visible = bordersReady && f > 0.002;
      patchMat.opacity = f;
      dotMat.uniforms.uFade.value = f;
      dotMat.uniforms.uTime.value = time;
      for (let i = 0; i < arcMats.length; i++) {
        arcMats[i].uniforms.uFade.value = f;
        arcMats[i].uniforms.uTime.value = time;
      }
    },
    projectPins,
    anchorWorld,
    dispose() {
      borders.forget();
      group.removeFromParent();
      for (const d of disposables) d?.dispose?.();
    }
  };
}

// Editorial right-side ESA Gaia Tribute card HTML (compact to fit cleanly at 1280x609 CSS px).
export function buildTributeCardHtml() {
  const chips = ESA_MEMBERS.map(m => {
    const star = m.joined ? '<em>*</em>' : '';
    const title = m.hub ? `${m.name} (${m.hub})` : m.joined ? `${m.name} (joined ${m.joined})` : m.name;
    return `<div class="esa-chip${m.hub ? ' is-hub' : ''}" title="${title}">${flagSvg(m.code)}<span>${m.name}${star}</span></div>`;
  }).join('');

  return `
    <div class="ig-panel ig-tribute">
      <div class="ig-head">
        <span class="ig-kicker">ESA · Gaia Tribute</span>
        <span class="ig-tag">1993 to 2026</span>
      </div>
      <h3 class="esa-title">A tribute to Europe's Gaia team</h3>
      <p class="esa-lead">This project is a tribute to their decades of work, especially the extraordinary data processing and curation that turned raw starlight into a clean, open archive.</p>
      <div class="esa-stats">
        <div class="esa-stat"><b>23</b><span>Member States · 7 hub states</span></div>
        <div class="esa-stat"><b class="is-gold">~450 to 500</b><span>DPAC · 100+ institutes</span></div>
        <div class="esa-stat"><b>2,500 to 3,000</b><span>Total mission team</span></div>
        <div class="esa-stat"><b class="is-gold">1,500</b><span>Names in Gaia's memory</span></div>
      </div>
      <div class="esa-flags" aria-label="23 ESA Member States">${chips}</div>
      <div class="esa-milestones" aria-label="Gaia mission timeline">
        <div class="esa-ms"><b>1993</b><span>Proposed</span></div>
        <div class="esa-ms"><b>2000</b><span>Selected</span></div>
        <div class="esa-ms"><b>2013</b><span>Launch · L2</span></div>
        <div class="esa-ms is-done"><b>2025</b><span>Solar orbit</span></div>
      </div>
      <p class="esa-foot"><b style="color:#f6d98a">Gold:</b> 7 Gaia ops/DPAC hub nations (ES, FR, GB, IT, CH, DE, NL). <b style="color:#9ed0ff">Blue:</b> other ESA Member States. 6 European data centres · ~20 participating countries · ~50 companies (15 states). 1,500 contributor names uploaded to Gaia's memory before 2025 retirement. *Slovenia joined Jan 2025. Published ESA context (separate from Zenodo catalogue).</p>
    </div>
  `;
}
