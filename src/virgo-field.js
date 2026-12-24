// Four ordinary survey positions, at exactly the scale of survey-field.js.
// ATLAS3D Papers II, XV and XXI. The fitted r-band profiles give central
// surface brightness in solar units per square parsec, major-axis sigma in
// arcseconds and projected axis ratio. See 2MRS-SHAPES.md for the catalogue convention.
import * as T from 'three';
import { sphereMeetsView } from './view-bounds.js';
import { JET, virgoProof } from './proof-cosmic.js';

const STEP = 600 / 32767;
const RAD = Math.PI / 180;
const members = [
  {
    name: 'M87', row: 72728, xyz: [-221, 3338, -900],
    minor: [0.50815221, -0.19268748, -0.83943604], tilt: 84, logRe: 1.917, jk: 0.91,
    profile: [
      [7364.3, 0.318471, 1],
      [1985.6, 0.853169, 1],
      [825.44, 1.98781, 1],
      [1441.9, 4.36881, 1],
      [1368.7, 7.03156, 0.991],
      [1021.4, 11.9413, 0.96847],
      [551.57, 21.8093, 0.94586],
      [225.42, 48.869, 0.89786],
      [61.88, 120.714, 0.8]
    ]
  },
  {
    name: 'M84', row: 72744, xyz: [-124, 3132, -861],
    minor: [0.14665395, -0.25680217, -0.95527235], tilt: 88, logRe: 1.803, jk: 0.891,
    profile: [
      [1727.1, 0.771291, 0.8],
      [4419.8, 1.76802, 0.8],
      [4095.8, 2.8335, 0.8],
      [2118.3, 4.45879, 0.8],
      [1878.1, 6.67051, 0.87013],
      [677.79, 10.4505, 0.87017],
      [511.35, 17.7192, 0.88206],
      [253.28, 33.6532, 0.94889],
      [69.652, 90.391, 0.95]
    ]
  },
  {
    name: 'NGC 4435', row: 72748, xyz: [-144, 3023, -803],
    minor: [-0.93550802, 0.04840103, 0.34997441], tilt: 68, logRe: 1.53, jk: 1.035,
    profile: [
      [5321.1, 0.510732, 0.91826],
      [2728, 1.47232, 0.95],
      [3322.6, 2.96325, 0.75055],
      [1822.6, 4.82661, 0.78133],
      [109.99, 7.37428, 0.95],
      [618.08, 12.8208, 0.4],
      [187.82, 18.6082, 0.81088],
      [165.62, 20.3883, 0.4],
      [52.131, 46.9323, 0.82109],
      [20.458, 46.9323, 0.45005]
    ]
  },
  {
    name: 'NGC 4477', row: 72766, xyz: [-175, 3401, -855],
    minor: [-0.76398672, -0.19401379, -0.61537219], tilt: 27, logRe: 1.659, jk: 0.874,
    profile: [
      [12598, 0.357789, 0.95],
      [3673.3, 1.22578, 0.95],
      [2981.9, 2.68721, 0.95],
      [1438.4, 5.85792, 0.92036],
      [474.96, 12.4056, 0.95],
      [118.07, 36.4497, 0.9],
      [33.355, 66.1653, 0.9]
    ]
  }
];

// The same catalogue row also anchors the introductory camera.
export const VIRGO_ELLIPTICAL=new T.Vector3(...members[0].xyz).multiplyScalar(STEP);

// Project a published oblate Gaussian back into space. Its apparent minor
// axis and inclination constrain a plane but leave a choice of near side.
function components() {
  const anchors = [];
  const centres = [], axes = [], forms = [], colours = [], slots = [];
  for (const [slot, g] of members.entries()) {
    const centre = new T.Vector3(...g.xyz).multiplyScalar(STEP);
    const sight = centre.clone().normalize();
    const scale = centre.length() * RAD / 3600;
    const i = g.tilt * RAD;
    const pole = new T.Vector3(...g.minor).multiplyScalar(Math.sin(i))
      .addScaledVector(sight, -Math.cos(i)).normalize();
    const add = (point, axis, width, axial, amplitude, kind, colour) => {
      centres.push(point.x, point.y, point.z);
      axes.push(axis.x, axis.y, axis.z);
      forms.push(width, axial, amplitude, kind);
      colours.push(colour.r, colour.g, colour.b);
      slots.push(slot);
    };

    // J minus Ks orders a deliberately mild warm tint. One r-band image
    // cannot give a unique visible colour. The RGB transfer is illustrative.
    const tint = new T.Color(1, .84, .71).lerp(new T.Color(1, .74, .55), (g.jk - .87) / .17);
    const re = 10 ** g.logRe * scale;
    let widest = 0, flux = 0;
    for (const [peak, arcsec, q] of g.profile) {
      const sigma = arcsec * scale;
      const intrinsic = Math.sqrt((q * q - Math.cos(i) ** 2) / Math.sin(i) ** 2);
      widest = Math.max(widest, sigma);
      flux += peak * arcsec * arcsec * q;
      const colour = tint.clone().lerp(new T.Color(.90, .91, 1), .46 * sigma / (sigma + re));
      add(centre, pole, sigma, sigma * intrinsic, peak * q * .00037, 0, colour);
    }
    anchors.push({ centre, bound: 4 * widest, knots: 0 });

    // A compact point spread function and a faint outer wing keep the
    // centres legible at a distance. Both fade as the measured light resolves.
    const gain = Math.sqrt(flux / 1693979);
    add(centre, pole, re, .86, 1.33 * gain, 1, tint);
    add(centre, pole, re, 2.45, .108 * gain, 1, tint);

    if (g.name === 'M87') {
      // The jet is independent of the photometric major axis. Its projected
      // direction is at PA 290 degrees. Adopt 17 degrees to the line of sight.
      const tilt = 17 * RAD;
      const jet = new T.Vector3(.98064312, .01223585, -.19542096)
        .multiplyScalar(Math.sin(tilt)).addScaledVector(sight, -Math.cos(tilt)).normalize();
      const blue = new T.Color(.29, .72, 1);
      // One measured separation per knot, from the 1995 HST stack in
      // Meyer et al. (2013), Table 1. Widths and contrast are illustrative.
      for (const arcsec of [2.77, 5.86, 8.23, 11.01, 12.28, 14.29, 17.48]) {
        const point = centre.clone().addScaledVector(jet, arcsec * scale / Math.sin(tilt));
        const width = (.24 + .018 * arcsec) * scale;
        add(point, jet, width, 6 * width, 2.6, 2, blue);
        anchors[slot].knots = 6 * width;
      }
    }
  }

  // The galaxies are rebuilt, the knots of the jet were seen. Each kind has a
  // mesh of its own, so that one can step back without the other.
  const quads = jet => {
    const geometry = new T.InstancedBufferGeometry(), rows = [...slots.keys()].filter(i => (forms[4 * i + 3] === 2) === jet);
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
    geometry.setIndex([0,1,2, 0,2,3]);
    for (const [name, data, size] of [['aCentre', centres, 3], ['aAxis', axes, 3], ['aForm', forms, 4], ['aTint', colours, 3], ['aSlot', slots, 1]])
      geometry.setAttribute(name, new T.InstancedBufferAttribute(Float32Array.from(rows.flatMap(i => data.slice(size * i, size * (i + 1)))), size));
    geometry.instanceCount = rows.length;
    return geometry;
  };
  return { anchors, geometry: quads(false), knots: quads(true) };
}

const vertexShader = `
  attribute vec3 aCentre, aAxis, aTint;
  attribute vec4 aForm;
  attribute float aSlot;
  uniform vec4 uWeights;
  uniform vec2 uOptics;
  varying vec2 vOffset, vShape;
  varying vec3 vRay, vAxis, vLight;
  void main() {
    vec3 centre = (modelViewMatrix * vec4(aCentre, 1.)).xyz;
    float z = -centre.z;
    float gain = uWeights[int(aSlot)];
    gl_Position = vec4(2., 2., 2., 1.);
    if (gain <= 0. || z <= .03) return;

    float pixel = z / uOptics.x;
    float blur = .60 * pixel * uOptics.y;
    vec2 variance = aForm.xy * aForm.xy + vec2(blur * blur);
    float power = aForm.z * aForm.x * aForm.x / variance.x;
    if (aForm.w == 1.) {
      // Only this pair of extra components has a width in screen pixels.
      gain *= 1. - smoothstep(.8, 6., aForm.x / pixel);
      float sigma = pixel * aForm.y * uOptics.y;
      variance = vec2(sigma * sigma);
      power = aForm.z;
    }
    if (aForm.w == 2.) gain *= smoothstep(.1, .6, aForm.y / pixel);
    if (gain <= .00001) return;

    // Exact perspective bounds for a sphere enclosing this component.
    // The projected centre of the sphere moves off-axis at short range.
    float r2 = 16. * max(variance.x, variance.y);
    float den = z*z - r2;
    if (den <= 0.) return;
    vec2 halfSpan = (z * sqrt(r2) / den) * sqrt(vec2(den) + centre.xy * centre.xy);
    vOffset = centre.xy * (r2 / den) + halfSpan * position.xy;
    vRay = centre + vec3(vOffset, 0.);
    vAxis = mat3(modelViewMatrix) * aAxis;
    vShape = vec2(1. / variance.x, 1. - variance.y / variance.x);
    vLight = aTint * (gain * power);
    gl_Position = projectionMatrix * vec4(vRay, 1.);
  }`;

const fragmentShader = `
  varying vec2 vOffset, vShape;
  varying vec3 vRay, vAxis, vLight;
  void main() {
    // Integrate an axisymmetric Gaussian along this pixel's ray. Measuring
    // impact from the small offset avoids subtracting two large distances.
    vec3 ray = normalize(vRay);
    vec3 p = vec3(vOffset, 0.) - ray * dot(vOffset, ray.xy);
    float mu = dot(ray, vAxis);
    float q2 = max(.0001, 1. - vShape.y * (1. - mu*mu));
    float h = dot(p, vAxis);
    float r2 = max(0., dot(p,p) + vShape.y * h*h / q2) * vShape.x;
    float light = exp2(-.72134752 * r2) * inversesqrt(q2) * (1. - smoothstep(10.,16.,r2));
    gl_FragColor = vec4(vLight * light, 1.);
  }`;

// The parent is the same unscaled, translatable frame as the packed survey.
// Height is the render height in pixels. The caller controls layer opacity.
export function createVirgoField(scene) {
  const { anchors, geometry, knots } = components();
  const rows = new Int32Array(members.map(g => g.row));
  // What is drawn, and what will be left once the photographs are complete.
  const weights = new T.Vector4(0, 0, 0, 0), settled = new T.Vector4(0, 0, 0, 0);
  const optics = new T.Vector2(1, 1);
  const uniforms = { uWeights: { value: weights }, uOptics: { value: optics } };
  // Two materials with the same numbers and one program. What is measured and what is rebuilt can then step back apart.
  const [material, knotMaterial] = [0, 1].map(() => new T.ShaderMaterial({
    name: 'Virgo stellar light',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { ...uniforms },
    vertexShader, fragmentShader
  }));
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Virgo galaxies from 2MRS and ATLAS3D';
  mesh.renderOrder = -6;
  mesh.frustumCulled = false;
  mesh.visible = false;
  // The same program and the same place in the order. The renderer leaves the mesh out where no knot has any light.
  const jet = new T.Mesh(knots, knotMaterial);
  jet.name = 'Jet of M87';
  jet.renderOrder = mesh.renderOrder;
  jet.frustumCulled = false;
  jet.visible = false;
  mesh.add(jet);
  // Each member and the jet of M87, for the caption of a saved picture.
  const placeOf = j => anchors[j].centre.clone().applyMatrix4(mesh.matrixWorld);
  mesh.userData.shows = () => members.map(({ name }, j) => ({ key: name, name, centre: placeOf(j), radius: anchors[j].bound, open: true, light: weights.getComponent(j),
    data: ['2MRS', 'ATLAS3D'], reconstructed: name, proof: virgoProof(name) }));
  const host = anchors.findIndex(anchor => anchor.knots > 0);
  jet.userData.shows = () => ({ balls: [new T.Sphere(placeOf(host), anchors[host].bound)], light: resolved ? weights.getComponent(host) : 0,
    data: 'NASA/ESA Hubble, Meyer et al. (2013)', illustrated: 'width and contrast of the knots in the jet of M87', proof: JET });
  scene.add(mesh);

  const eye = new T.Vector3();
  const sphere = new T.Sphere();
  let disposed = false, resolved = false;
  return {
    weights, settled,
    // Validate the row in the actual draw buffer before replacing its light.
    // A changed catalogue falls back to its own point for that member.
    surveyRows(records, stride) {
      for (const [j, { row, xyz }] of members.entries()) {
        const k = row * stride;
        const match = stride === 4 && (records[k + 3] & 7) === 1
          && xyz.every((v, axis) => records[k + axis] === v);
        rows[j] = match ? row : -1;
      }
      return rows;
    },
    // Photographs show these galaxies on the map. The modelled light returns
    // on approach, where M87 also shows its jet.
    update(camera, height, opacity, photographed = null, photoGain = 0) {
      mesh.visible = jet.visible = resolved = false;
      weights.set(0, 0, 0, 0);
      settled.set(0, 0, 0, 0);
      if (disposed || !(opacity > 0) || !(height > 0)) return;
      const focal = .5 * height * camera.projectionMatrix.elements[5];
      if (!(focal > 0)) return;
      const scale = T.MathUtils.clamp(Math.sqrt(height / 800), .85, 1.45);
      optics.set(focal, scale);
      camera.updateWorldMatrix(true, false);
      mesh.updateWorldMatrix(true, false);
      eye.setFromMatrixPosition(camera.matrixWorld);
      const alpha = Math.min(1, opacity);
      for (let j = 0; j < anchors.length; ++j) {
        if (rows[j] < 0) continue;
        const { centre, bound, knots } = anchors[j];
        sphere.center.copy(centre).applyMatrix4(mesh.matrixWorld);
        const d = eye.distanceTo(sphere.center);
        let gain = 0, photo = 0;
        if (d < 57 && d > .16) {
          // Four sigma of the widest profile or the screen-space wing.
          const pixel = d * scale / focal;
          sphere.radius = Math.max(Math.hypot(bound, 2.4 * pixel), 9.8 * pixel);
          if (sphereMeetsView(camera, sphere)) {
            gain = alpha * T.MathUtils.smoothstep(d, .16, .30)
              * (1 - T.MathUtils.smoothstep(d, 50, 57));
            if (photographed?.[4 * rows[j] + 2]) photo = T.MathUtils.smoothstep(d, .9, 2.2);
          }
        }
        settled.setComponent(j, gain * (1 - photo));
        gain *= 1 - photoGain * photo;
        weights.setComponent(j, gain);
        if (gain > .00001) mesh.visible = true;
        // The shader leaves out knots shorter than a tenth of a pixel. Towards the
        // edge of the frame a pixel is smaller there, so the mesh is kept a little longer.
        if (gain > .00001 && knots > .05 * d / focal) jet.visible = true;
        if (gain > .00001 && knots > .1 * d / focal) resolved = true;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      mesh.visible = false;
      weights.set(0, 0, 0, 0);
      settled.set(0, 0, 0, 0);
      mesh.removeFromParent();
      geometry.dispose();
      knots.dispose();
      material.dispose();
      knotMaterial.dispose();
    }
  };
}
