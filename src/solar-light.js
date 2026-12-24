// The compressed scene has one visible Sun. All contacts below describe
// the displayed geometry. No orbit or eclipse is tied to a calendar date.
import { Matrix3, Matrix4, Quaternion, Vector3, Vector4, Euler } from 'three';

export const SUN_POS = new Vector3(0, 0, -205);
export const SUN_RADIUS = 19.5;
export const EARTH_DOT_POS = new Vector3(5.5, .06, -54);
export const MOON_DOT_OFFSET = new Vector3(2.15, 1.35, -.55);
// Both views of Earth and Moon share one sunlight. The colour map of the Moon
// averages .48, about four times the .12 that the Moon reflects, so its share is
// lower. The night side is brighter than real earthshine, to keep a trace of it.
// Close to the Moon the picture is exposed for the Moon instead of for Earth.
// See PLANET-IMAGERY.md.
export const EARTH_SUNLIGHT = 2.1;
export const MOON_SUNLIGHT = .51;
export const MOON_EARTHSHINE = .042;
export const MOON_EXPOSURE = 1.96;

// Rotate the camera and Earth by the same angle. The cut to Europe then
// preserves the light on the map without ever moving the light as we zoom.
export function europeFrame(direction) {
  const shot = new Vector3(-.28, .36, .89).normalize();
  const to = direction.clone().normalize();
  const pitch = Math.atan2(shot.y, shot.z) - Math.asin(to.y / Math.hypot(shot.y, shot.z));
  const yaw = Math.atan2(to.x, to.z) - Math.atan2(shot.x, Math.sqrt(1 - shot.x ** 2 - to.y ** 2));
  return new Quaternion().setFromEuler(new Euler(pitch, yaw, 0, 'YXZ'));
}

export const SOLAR_EUROPE_FRAME = europeFrame(SUN_POS.clone().sub(EARTH_DOT_POS));

// The two chapters use different drawing scales. Preserve the lunar phase
// and sky direction across the cut, including the orientation of the map.
export const LUNAR_FRAME = (() => {
  const near = MOON_DOT_OFFSET.clone().normalize().negate();
  const west = new Vector3().crossVectors(near, new Vector3(0, 1, 0)).normalize();
  const pole = new Vector3().crossVectors(west, near);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(near, pole, west));
})();

const MAX_CASTERS = 7; // Seven moons in the largest represented system.
const clamp = x => Math.max(-1, Math.min(1, x));
const polarAxis = new Vector3(0, 1, 0);

// Integrate over parallel chords of the projected disc. The Chebyshev
// weights include each chord's length. Equal angular steps
// along it put more samples near the limb. Store just the two axes.
function discRule(width, height) {
  const chords = [], arcs = [];
  let area = 0, span = 0;
  for (let j = 0; j < height; j++) {
    const a = Math.PI * (j + .5) / height;
    const z = Math.sin(a);
    arcs.push({ y: Math.cos(a), z });
    span += z;
  }
  for (let i = 1; i <= width; i++) {
    const a = Math.PI * i / (width + 1);
    const half = Math.sin(a), weight = half * half;
    chords.push({ x: Math.cos(a), half, weight });
    area += weight * span;
  }
  return { chords, arcs, area, span };
}
const broadShadow = discRule(24, 16), sharpShadow = discRule(96, 32);

// Project the disc contacts on to the plane perpendicular to the ray.
// For blocker distance d and radius R, the two tangent limits are
// R cos(a) +/- sqrt(d*d - R*R) sin(a), with a the Sun's angular radius.
// Intersect the two projected circles only for partial coverage. Solar
// limb darkening and the small ellipticity of a transformed penumbra
// are omitted. The central shadow ray uses the actual oblate silhouette.
export function sunlightFraction(toSun, sunRadius, toBody, radius) {
  const d = toSun.length();
  const depth = toBody.dot(toSun) / d;
  if (depth <= 0 || depth >= d || radius <= 0) return 1;
  const r2 = toBody.lengthSq();
  const s = sunRadius / d;
  const b = Math.sqrt(Math.max(0, r2 - depth * depth));
  const h = radius * Math.sqrt(1 - s * s);
  const a = Math.sqrt(Math.max(0, r2 - radius * radius)) * s;
  if (b >= h + a) return 1;
  if (b <= h - a) return 0;
  if (b <= a - h) return 1 - radius * radius / (s * s * r2);
  const x = (b * b + a * a - h * h) / (2 * b);
  const y = Math.sqrt(Math.max(0, a * a - x * x));
  const overlap = a * a * Math.acos(clamp(x / a)) + h * h * Math.acos(clamp((b - x) / h)) - b * y;
  return Math.max(0, Math.min(1, 1 - overlap / (Math.PI * Math.min(a * a, h * h)) * Math.min(1, radius * radius / (s * s * r2))));
}

export const SUN_VISIBILITY_GLSL = `
  float sunlightFraction(vec3 toSun, float sunRadius, vec3 toBody, float radius) {
    float invD = inversesqrt(dot(toSun, toSun));
    vec3 ray = toSun * invD;
    float depth = dot(toBody, ray);
    if (depth <= 0. || depth * invD >= 1. || radius <= 0.) return 1.;
    float d2 = dot(toBody, toBody);
    float s = sunRadius * invD;
    float b = length(toBody - depth * ray);
    float h = radius * sqrt(1. - s * s);
    float a = sqrt(max(0., d2 - radius * radius)) * s;
    if (b >= h + a) return 1.;
    if (b <= h - a) return 0.;
    if (b <= a - h) return 1. - radius * radius / (s * s * d2);
    float x = (b * b + a * a - h * h) / (2. * b);
    float y = sqrt(max(0., a * a - x * x));
    vec2 arc = acos(clamp(vec2(x / a, (b - x) / h), -1., 1.));
    float overlap = dot(vec2(a * a, h * h), arc) - b * y;
    float coverage = overlap / (3.14159265 * min(a * a, h * h));
    return clamp(1. - coverage * min(1., radius * radius / (s * s * d2)), 0., 1.);
  }

  // Approximate the mean positive cosine over a uniform solar disc at
  // sunrise and sunset. At the horizon the factor is 2 / (3 pi).
  float solarCosine(float nl, float width) {
    float edge = max(0., width - abs(nl));
    return max(0., nl) + .21220659 * edge * edge / max(width, .000001);
  }
`;

export const LOCAL_SUN_GLSL = SUN_VISIBILITY_GLSL + `
  uniform vec4 uLocalSun;
  uniform float flatten;
  float globeVisibility(vec3 p) {
    vec3 polar = vec3(1., 1. / flatten, 1.);
    return sunlightFraction((uLocalSun.xyz - p) * polar, uLocalSun.w, -p * polar, 1.);
  }
  #ifdef HAS_RING
    uniform sampler2D uProfile;
    uniform vec2 uRingUV;
    float ringVisibility(vec3 p) {
      vec3 s = uLocalSun.xyz - p;
      float t = -p.y / (s.y < 0. ? min(s.y, -.00001) : max(s.y, .00001));
      float u = length(p.xz + s.xz * t) * uRingUV.x + uRingUV.y;
      float elevation = max(.01, abs(s.y) / length(s));
      // Include the finite solar disc in the mip footprint. Use the same
      // radial optical depth as the rings, through a single filtered read.
      float blur = abs(t) * uLocalSun.w * uRingUV.x / elevation;
      float footprint = max(fwidth(u), blur) * float(textureSize(uProfile, 0).x);
      float opacity = textureLod(uProfile, vec2(u, .5), log2(max(1., footprint))).a;
      if (t <= 0. || t >= 1. || u <= 0. || u >= 1.) return 1.;
      return pow(max(.0001, 1. - opacity), 1. / elevation);
    }
  #endif
`;

export const MOON_SHADOW_GLSL = LOCAL_SUN_GLSL + `
  uniform int uCasterCount;
  uniform vec4 uCasters[${MAX_CASTERS}];
  #ifdef IRREGULAR_CASTERS
    uniform mat3 uShapes[2];
  #endif
  float moonVisibility(vec3 p) {
    float light = 1.;
    for (int i = 0; i < uCasterCount; ++i) {
      vec3 s = uLocalSun.xyz - p;
      vec3 c = uCasters[i].xyz - p;
      #ifdef IRREGULAR_CASTERS
        s = uShapes[i] * s;
        c = uShapes[i] * c;
      #endif
      light *= sunlightFraction(s, uLocalSun.w, c, uCasters[i].w);
    }
    return light;
  }
`;

export const HOST_SHADOW_GLSL = LOCAL_SUN_GLSL + `
  uniform vec3 uPlanetPos;
  uniform mat3 uToHost;
  float hostVisibility(vec3 worldPoint) {
    vec3 p = uToHost * (worldPoint - uPlanetPos);
    float light = globeVisibility(p);
    #ifdef HAS_RING
      light *= ringVisibility(p);
    #endif
    return light;
  }
`;

// One frame per planet. Reuse its transforms and bounded list of moon
// silhouettes for both the planet and its rings. No shadow map is needed.
export function makeSolarLight(planet) {
  const { root, uniforms: u } = planet;
  const centre = new Vector3(), direction = new Vector3(), sun = new Vector3();
  const toHost = new Matrix3(), localSun = new Vector4();
  const casters = Array.from({ length: MAX_CASTERS }, () => new Vector4());
  const offset = new Vector3(), ray = new Vector3(), blocker = new Vector3();
  const shape = new Matrix4(), tilt = new Quaternion(), axes = new Vector3();
  const across = new Vector3(), along = new Vector3(), front = new Vector3();
  const chord = new Vector3(), point = new Vector3();
  let distance, receiver = 1;
  u.uPlanetPos = { value: centre };
  u.uToHost = { value: toHost };
  u.uLocalSun = { value: localSun };
  u.uCasterCount = { value: 0 };
  u.uCasters = { value: casters };
  u.uSunVisibility = { value: 1 };

  const source = SUN_POS.clone();
  function begin(story = null) {
    root.updateWorldMatrix(true, false);
    centre.setFromMatrixPosition(root.matrixWorld);
    toHost.setFromMatrix4(root.matrixWorld).invert();
    direction.subVectors(SUN_POS, centre);
    sun.copy(direction).applyMatrix3(toHost);
    // Hold the solar direction fixed. Story uses the local physical
    // distance and angular radius for all receivers and shadow casters.
    if (story) {
      sun.setLength(story.distance);
      source.copy(sun).applyMatrix4(root.matrixWorld);
    } else {
      source.copy(SUN_POS);
    }
    distance = sun.length();
    const radius = story ? story.radius : SUN_RADIUS * distance / direction.length();
    localSun.set(sun.x, sun.y, sun.z, radius);
    direction.normalize();
    u.sun.value.copy(sun).normalize();
    u.uCasterCount.value = 0;
    u.uSunVisibility.value = 1;
    if (u.uRingUV) receiver = (1 - u.uRingUV.value.y) / u.uRingUV.value.x;
  }

  function moonUniforms(irregular) {
    if (irregular && !u.uShapes) {
      planet.shell.material.defines.IRREGULAR_CASTERS = 1;
      u.uShapes = { value: [new Matrix3(), new Matrix3()] };
    }
    return {
      uToHost: u.uToHost, uPlanetPos: u.uPlanetPos, uLocalSun: u.uLocalSun,
      flatten: u.flatten, uSunPos: { value: source }, uSun: { value: direction.clone() },
      uSunVisibility: { value: 1 },
      ...(u.uProfile && { uProfile: u.uProfile, uRingUV: u.uRingUV })
    };
  }

  function planetVisibility(point, extra = 0) {
    ray.subVectors(sun, point);
    blocker.copy(point).negate();
    ray.y /= u.flatten.value;
    blocker.y /= u.flatten.value;
    return sunlightFraction(ray, localSun.w, blocker, 1 + extra);
  }

  // The card measures direct sunlight over the moon's disc as seen from
  // the Sun. Only the selected moon needs this integral. A future angle
  // requests a first light test and can stop at the first illuminated point.
  function sampleDisc(moon, futureAngle) {
    const { r, scale, plane, mesh } = moon;
    const bound = r * (scale ? Math.max(...scale) : 1) / u.flatten.value;
    // Every ray from the moon differs from the corresponding centre
    // ray by at most this bound anywhere between the moon and the Sun.
    if (planetVisibility(offset, bound) === 1) return 1;
    if (planetVisibility(offset, -bound) === 0) return 0;

    // Parallel rays from the centre of the Sun define the projection.
    // A triaxial moon becomes a sphere in its own unscaled coordinates.
    // The projected area factor is constant and cancels in the mean.
    front.subVectors(sun, offset);
    across.copy(offset);
    if (scale) {
      axes.fromArray(scale);
      if (futureAngle === undefined) tilt.copy(mesh.quaternion);
      else tilt.setFromAxisAngle(polarAxis, (moon.meridian ?? 0) - futureAngle);
      tilt.premultiply(plane.quaternion).invert();
      front.applyQuaternion(tilt).divide(axes);
      across.applyQuaternion(tilt).divide(axes);
      tilt.invert();
    }
    front.normalize();
    along.crossVectors(front, across);
    if (along.lengthSq() < 1e-20) {
      if (Math.abs(front.z) < .9) along.set(-front.y, front.x, 0);
      else along.set(front.z, 0, -front.x);
    }
    along.normalize();
    across.crossVectors(along, front);
    if (scale) {
      across.multiply(axes).applyQuaternion(tilt);
      along.multiply(axes).applyQuaternion(tilt);
      front.multiply(axes).applyQuaternion(tilt);
    }
    // Charon is unusually large compared with the width of Pluto's
    // penumbra. Resolve the narrow transition only when needed.
    const rule = bound * distance > 4 * localSun.w * offset.length() ? sharpShadow : broadShadow;
    // On a spherical moon a complete chord can often be classified at
    // once. Project it perpendicular to the axis from planet to Sun.
    // The solar disc can shift a ray by at most t times its radius at
    // the planet. The tilt of the moon's projection adds a smaller slip.
    const depth = -offset.dot(u.sun.value);
    const radial = Math.sqrt(Math.max(0, offset.lengthSq() - depth * depth));
    const cosine = front.dot(u.sun.value);
    let lit = Infinity, dark2 = -1;
    if (!scale && depth > r && distance > localSun.w + 1) {
      const t = (depth + r + 1) / (distance - localSun.w + depth + r);
      const slip = r * Math.abs(across.dot(u.sun.value));
      lit = (1 + t * localSun.w) / (1 - t) + slip;
      dark2 = Math.max(0, u.flatten.value - t * localSun.w - slip) ** 2;
    }
    let light = 0;
    for (const { x, half, weight } of rule.chords) {
      const b = Math.abs(radial + x * r * cosine), h = half * r;
      if (b >= lit) {
        if (futureAngle !== undefined) return 1;
        light += weight * rule.span;
        continue;
      }
      if (b * b + h * h <= dark2) continue;
      chord.copy(offset).addScaledVector(across, x * r);
      let sum = 0;
      for (const { y, z } of rule.arcs) {
        point.copy(chord).addScaledVector(along, h * y).addScaledVector(front, h * z);
        const visible = planetVisibility(point);
        if (futureAngle !== undefined && visible > 0) return 1;
        sum += z * visible;
      }
      light += weight * sum;
    }
    return light / rule.area;
  }

  function discVisibility(moon) {
    offset.copy(moon.mesh.position).applyQuaternion(moon.plane.quaternion);
    return sampleDisc(moon);
  }

  // Only the explicit daylight control advances the orbits. Seek full
  // clearance for that control and first light for the countdown.
  function daylightDelay(moon, orbitTime, clearDisc) {
    const { r, scale, phase, speed, orbitR, plane } = moon;
    if (!speed) return 0;
    const extra = clearDisc ? r * (scale ? Math.max(...scale) : 1) / u.flatten.value : 0;
    const step = Math.PI / (32 * Math.abs(speed));
    let lo = 0, hi = 0;
    for (let i = 0; i < 80; i++) {
      const t = hi ? (lo + hi) * .5 : lo + step;
      const a = phase - (orbitTime + t) * speed;
      offset.set(Math.cos(a) * orbitR, 0, Math.sin(a) * orbitR).applyQuaternion(plane.quaternion);
      const light = clearDisc ? planetVisibility(offset, extra) : sampleDisc(moon, a);
      if (clearDisc ? light >= 1 : light > 0) hi = t;
      else lo = t;
      if (hi && hi - lo < .005) return hi;
      if (!hi && lo >= 64 * step) break;
    }
    return hi;
  }

  function addMoon(moon) {
    const { mesh, plane, r, scale } = moon;
    const mu = moon.mat.uniforms;
    offset.copy(mesh.position).applyQuaternion(plane.quaternion);
    mu.uSun.value.copy(offset).applyMatrix4(root.matrixWorld).sub(source).normalize().negate();

    // Plumes use the centre sample. The surface tests individual
    // points, including partial eclipses over just one limb.
    mu.uSunVisibility.value = planetVisibility(offset);

    // Reject blockers that cannot intersect any segment joining the
    // receiving sphere (including rings) to any point of the solar disc.
    const z = offset.dot(u.sun.value);
    const bound = r * (scale ? Math.max(...scale) : 1);
    if (z < -receiver - bound) return;
    const t = Math.min(1, (z + receiver + bound) / (distance - localSun.w + receiver));
    const limit = receiver + bound + t * Math.max(0, localSun.w - receiver);
    if (offset.lengthSq() - z * z > limit * limit) return;
    const index = u.uCasterCount.value++;
    casters[index].set(offset.x, offset.y, offset.z, r);
    if (scale) {
      // Phobos and Deimos cast their rotating triaxial silhouettes. The
      // smaller relief features in their procedural meshes are omitted.
      tilt.multiplyQuaternions(plane.quaternion, mesh.quaternion);
      shape.makeRotationFromQuaternion(tilt).scale(axes.fromArray(scale)).invert();
      u.uShapes.value[index].setFromMatrix4(shape);
    }
    if (moon.id === 'charon') u.uSunVisibility.value = sunlightFraction(sun, localSun.w, offset, r);
  }

  return { direction, begin, moonUniforms, addMoon, discVisibility, daylightDelay };
}
