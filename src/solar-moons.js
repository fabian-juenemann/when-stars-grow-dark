import * as T from 'three';
import { LOCAL_SUN_GLSL } from './solar-light.js';
import { FROM, drawn } from './proof-sources.js';

// Local scales for the two Story passages. Planet sizes use equatorial
// radii in km. Moon columns give mean radius and semimajor axis in km,
// approximate period in days and a staged starting angle in radians.
// https://ssd.jpl.nasa.gov/planets/phys_par.html
// https://ssd.jpl.nasa.gov/sats/phys_par/sep.html
// https://ssd.jpl.nasa.gov/sats/elem/sep.html
export const equatorKm = {
  mars: 3396.19, jupiter: 71492, saturn: 60268, uranus: 25559, neptune: 24764
};

// These circular paths use illustrative orbital planes and phases.
// The initial Io, Europa and Ganymede angles satisfy the Laplace relation.
// https://www.aanda.org/articles/aa/pdf/2018/09/aa32856-18.pdf
const moonKm = {
  phobos:    [11.08,     9375,   .3187,   5.630],
  deimos:    [6.2,      23457,  1.2625,   2.080],
  io:        [1821.49, 421800,  1.762732, 4.350],
  europa:    [1560.8,  671100,  3.525463, 2.960],
  ganymede:  [2631.2, 1070400,  7.155588, (Math.PI - 4.35 + 3 * 2.96) / 2],
  callisto:  [2410.3, 1882700, 16.69044,  3.100],
  mimas:     [198.2,   186000,   .942422, 4.030],
  enceladus: [252.1,   238400,  1.370218, 0.540],
  tethys:    [531.1,   295000,  1.887802, 1.470],
  dione:     [561.4,   377700,  2.736916, 1.955],
  rhea:      [763.5,   527200,  4.517503, 1.140],
  titan:     [2574.76,1221900, 15.945448, 1.690],
  iapetus:   [734.3,  3561700, 79.331002, 5.140],
  miranda:   [235.8,   129846,  -1.413479, 5.150],
  ariel:     [578.9,   190929,  -2.520379, 4.120],
  umbriel:   [584.7,   265986,  -4.144177, 4.920],
  titania:   [788.9,   436298,  -8.705869, 4.380],
  oberon:    [761.4,   583511, -13.463237, 4.700],
  triton:    [1352.6,  354800, -5.8792,   5.680]
};

// Rotate these two illustrative nodes about the parent pole to keep
// the outer moons in the field. This leaves their inclinations intact.
const nodes = { triton: 5.58, iapetus: 4.08 };

// Host direction, pole and along-track axes. The long axis faces Mars.
// https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html
const axesKm = { phobos: [13, 9.1, 11.4], deimos: [7.8, 5.1, 6] };

export function storyOrbit({ id, parentKey }) {
  if (!Object.hasOwn(moonKm, id)) return null;
  const [radius, axis, days, phase] = moonKm[id];
  const host = equatorKm[parentKey];
  // Same accelerated clock as the Jupiter map in solar-clouds.js.
  const speed = 2 * Math.PI * (.41354 / 500) / days;
  return { r: radius / host, orbitR: axis / host, speed, phase,
    scale: axesKm[id]?.map(a => a / radius) };
}

// Each silhouette, shader and light query follows the same active orbit.
// Restore the larger interactive models before the first Explore pick.
export function setMoonScale(moon, story, sphere) {
  if (!moon.story) return;
  Object.assign(moon, story ? moon.story : moon.explore);
  const { mesh, r, scale, plane, incl } = moon;
  if (nodes[moon.id]) {
    plane.rotation.set(incl, story ? nodes[moon.id] : 0, incl * .4, story ? 'YXZ' : 'XYZ');
  }
  mesh.geometry = story ? sphere : moon.geo || sphere;
  if (scale) {
    mesh.scale.fromArray(scale).multiplyScalar(r);
    // Mars has two dark moons. Keep the untextured preview close to
    // their roughly 7% normal reflectance before the artistic grade.
    // https://www.nationalacademies.org/read/25357/chapter/3
    const u = moon.mat.uniforms;
    u.uTint.value.set(moon.tint);
    if (story && !u.uHasMap.value) u.uTint.value.multiplyScalar(.22);
  } else mesh.scale.setScalar(r);
}

// A small optical footprint for the light from unresolved moons. Keep
// the mesh, its occultations and its shadow at their actual local scale.
// The profile covers gaps between pixel samples. Its energy falls with
// apparent area and the Lambert phase function. No minimum brightness.
// It is drawn for discs between these two diameters in pixels.
const FAINTEST = .04, LARGEST = 2.4;
export function makeMoonFootprints(entries, track) {
  const batches = [];
  const viewport = new T.Vector4(), point = new T.Vector3();
  for (const key of Object.keys(equatorKm)) {
    const moons = entries.filter(m => m.parentKey === key);
    const { root, mat } = moons[0];
    const { uLocalSun, flatten, uProfile, uRingUV } = mat.uniforms;
    const geo = track(new T.BufferGeometry());
    const centres = new T.BufferAttribute(new Float32Array(3 * moons.length), 3);
    const discs = new T.BufferAttribute(new Float32Array(4 * moons.length), 4);
    geo.setAttribute('position', centres.setUsage(T.DynamicDrawUsage));
    geo.setAttribute('disc', discs);
    const height = { value: 1 };
    const material = track(new T.ShaderMaterial({
      name: 'Unresolved moons',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uHeight: height, uLocalSun, flatten, ...(uProfile && { uProfile, uRingUV }) },
      defines: uProfile ? { HAS_RING: 1 } : {},
      vertexShader: `
        attribute vec4 disc;
        uniform vec4 uLocalSun;
        uniform float uHeight;
        varying vec3 vCentre, vLight;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * view;
          gl_PointSize = 5.;
          vCentre = position;
          float d = disc.w * length(modelMatrix[0].xyz) * uHeight * projectionMatrix[1][1]
            / max(.0001, -view.z);
          if (d >= ${LARGEST} || d < ${FAINTEST}) {
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          vec3 light = normalize(mat3(modelViewMatrix) * (uLocalSun.xyz - position));
          float cosA = clamp(dot(light, normalize(-view.xyz)), -1., 1.);
          float phase = (sqrt(max(0., 1. - cosA * cosA)) + acos(-cosA) * cosA) / 3.14159265;
          float area = .28 * d * d * (1. - smoothstep(.85, ${LARGEST}, d));
          vLight = disc.rgb * (phase * area);
        }
      `,
      fragmentShader: `
        ${LOCAL_SUN_GLSL}
        varying vec3 vCentre, vLight;
        void main() {
          vec2 offset = (gl_PointCoord - .5) * 5.;
          float light = globeVisibility(vCentre);
          #ifdef HAS_RING
            light *= ringVisibility(vCentre);
          #endif
          gl_FragColor = vec4(vLight * (light * exp(-1.12 * dot(offset, offset))), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    const points = new T.Points(geo, material);
    points.name = 'Moon light ' + key;
    points.userData.proof = drawn('points of light for distant moons', FROM.moonOrbits);
    points.frustumCulled = points.visible = false;
    points.userData.still = true;
    points.renderOrder = -1;
    // Only the moons that this camera leaves as points of light speak here, by the rule of the shader.
    points.userData.shows = camera => {
      const { matrixWorld } = points, scale = point.setFromMatrixColumn(matrixWorld, 0).length();
      const balls = moons.map((_, i) => new T.Sphere(new T.Vector3().fromBufferAttribute(centres, i).applyMatrix4(matrixWorld), discs.getW(i) * scale))
        .filter(({ center, radius }) => {
          const depth = -point.copy(center).applyMatrix4(camera.matrixWorldInverse).z;
          const d = radius * height.value * camera.projectionMatrix.elements[5] / Math.max(.0001, depth);
          return d >= FAINTEST && d < LARGEST;
        });
      return balls.length ? { balls, illustrated: 'light of small moons' } : null;
    };
    points.onBeforeRender = renderer => { height.value = renderer.getCurrentViewport(viewport).w; };
    root.add(points);
    batches.push({ root, moons, points, centres, discs });
  }
  return {
    update(story) {
      for (const { root, moons, points, centres, discs } of batches) {
        points.visible = story && root.visible;
        if (!points.visible) continue;
        for (let i = 0; i < moons.length; i++) {
          const m = moons[i];
          point.copy(m.mesh.position).applyQuaternion(m.plane.quaternion);
          centres.setXYZ(i, point.x, point.y, point.z);
          const colour = m.mat.uniforms.uTint.value;
          discs.setXYZW(i, .48 * colour.r, .48 * colour.g, .48 * colour.b, m.r);
        }
        centres.needsUpdate = discs.needsUpdate = true;
        points.geometry.computeBoundingSphere();
      }
    },
    dispose() {
      for (const { points } of batches) points.removeFromParent();
    }
  };
}
