// The Gaia spacecraft, drawn in code: materials, light, levels of detail and the two lines of sight.
//
// gaia-shape.js holds the shape in metres, GAIA-SPACECRAFT.md the sources. The class is Illustration: large dimensions
// are published, small parts are placed by eye. Light of the Sun, its shadows and the angle of 106.5 degrees are
// computed. On the side in shadow a weak, even light is added that does not exist beside L2, because the payload
// would otherwise be a black outline. It is an aid to the eye and is named as one in the texts. `soft` sets its strength.
import * as T from 'three';
import { FOIL_GLSL, foilMapSteps, releaseFoilMap } from '/saltkit/engine/foil.js';
import { SmoothEdges } from '/saltkit/engine/smooth-edges.js';
import { steadyLine } from '/saltkit/engine/steady-marks.js';
import { bakeInSlices, drainBake } from './bake-slice.js';
import { cellShape, GAIA, KINDS, RING_TILE, ringSteps, SENSORS, shapeSteps, THRUSTERS, TRIANGLE } from './gaia-shape.js';

const METRE = 1 / GAIA.across;           // The shield is one unit wide in the frame of the scene.
const LOW = 1.75;                        // Metres from the shield up to the origin, near the centre of mass on the picture.
const NEAR = 50, MIDDLE = 220;           // Metres at which the next level of detail starts
const REACH = 42;                        // Drawn length of a line of sight, metres
const BESIDE = .5;                       // Metres above and below the shield within which the order of drawing stays

/** Height in the frame of the scene of a height in metres above the shield. */
export const craftHeight = y => (y - LOW) * METRE;

// Per kind: colour of the scattered light, colour of the reflection, roughness, depth of the creases, and the size of
// one tile of creases across and along the foil in metres. Judged against photographs of the flight model.
const LOOK = {
  amber:    [[.150, .060, .012], [.92, .52, .16], .46, .46, 1.30, 2.60],
  silver:   [[.085, .085, .088], [.80, .81, .83], .25, .34, 1.10, 3.00],
  gold:     [[.260, .130, .028], [.90, .58, .20], .26, .34, 0.90, 1.10],
  black:    [[.070, .071, .078], [.260, .270, .300], .33, .80, 0.95, 0.80], // Never in the Sun
  carbon:   [[.012, .012, .013], [.045, .045, .048], .42, 0, 1, 1],
  metal:    [[.090, .090, .092], [.72, .72, .73], .34, .03, 1, 1],
  roof:     [[.260, .258, .250], [.66, .66, .65], .32, .50, 0.90, 0.90],
  wrap:     [[.050, .050, .052], [.64, .64, .65], .30, .38, 0.42, 0.42],
  radiator: [[.030, .032, .036], [.84, .86, .90], .12, .012, 1, 1],
  ribs:     [[.330, .335, .340], [.05, .05, .05], .55, 0, 1, 1],
  ceramic:  [[.085, .078, .068], [.06, .06, .058], .48, 0, 1, 1],
  mirror:   [[.004, .004, .004], [.93, .94, .95], .07, 0, 1, 1],
  dark:     [[.005, .005, .005], [.03, .03, .03], .70, .30, 1, 1],
  nozzle:   [[.030, .025, .022], [.30, .26, .23], .36, 0, 1, 1],
  trim:     [[.230, .130, .035], [.88, .62, .26], .32, .12, 0.5, 0.5]
};

const num = (x, digits = 5) => { const s = String(+x.toFixed(digits)); return /[.e]/.test(s) ? s : s + '.'; };
const vec = list => `vec${list.length}(${list.map(x => num(x)).join(', ')})`;

// Light and shadow, the same for foil and cells. All places are in metres in the frame of the spacecraft.
const LIGHT = `
precision highp float;
uniform vec3 uSun, uFill, uSide, uEye;
uniform float uSoft;
varying vec3 vAt;
const vec3 SUNLIGHT = vec3(6., 5.82, 5.5);

// Beyond 0 a place on the plane of the shield is outside its outline. The middle has no direction, so it gets any.
float outline(vec2 p) {
  float turn = mod(atan(p.x, dot(p, p) < 1e-12 ? 1. : p.y), ${num(Math.PI / 6, 7)}) - ${num(Math.PI / 12, 7)}, r = length(p), rest = ${num(Math.PI / 12, 7)} - abs(turn);
  float x = r * sin(rest) / ${num(TRIANGLE.outerHalf)};
  return max(r * cos(turn) - ${num(GAIA.across / 2)}, r * cos(rest) - ${num(TRIANGLE.outerAt)} + ${num(GAIA.draw)} * max(0., 1. - x * x));
}
// Share of the Sun that reaches a place. The shield keeps everything behind it dark. On its bright side the launcher ring
// and the antenna throw shadows.
float sunAt(vec3 p) {
  vec2 lean = uSun.xz / max(-uSun.y, .05);
  if (p.y > .04) return smoothstep(-.008, .008, outline(p.xz + lean * p.y));
  float r = length(p.xz), lit = 1.;
  if (r < 1.3) {
    float end = length(p.xz + lean * max(p.y + .1, 0.)), wall = ${num(GAIA.launcherRing / 2)};
    float beyond = r < wall ? end - wall : wall - end;
    lit = 1. - smoothstep(-.004, .004, beyond) * step(.0135, abs(r - wall));
    float k = .589, high = ${num(GAIA.antenna[1])}, span = length(lean);
    float base = ${num(GAIA.antenna[0] / 2)} + k * min(p.y + .055, 0.);
    if (r > base + .006 && p.y > -.3) {
      vec2 d = lean / span; float slope = k / span, along = dot(p.xz, d), off = abs(p.x * d.y - p.z * d.x);
      float s = clamp(-along - off * slope / sqrt(max(1. - slope * slope, .01)), 0., (p.y + .055 + high) * span);
      float near = length(p.xz + s * d) - base + slope * s;
      lit *= smoothstep(-.004, .004, near);
    }
  }
  return lit;
}
// The direction in the middle between the Sun and the eye. With both exactly opposite there is none.
vec3 between(vec3 v) { vec3 h = uSun + v; return h / max(length(h), 1e-4); }
float ggx(float nh, float nl, float nv, float a2) {
  float d = nh * nh * (a2 - 1.) + 1.;
  return a2 / (3.14159 * d * d) * .5 / (nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2) + 1e-4);
}
vec3 fresnel(vec3 f0, float c, float shine) { float x = 1. - c, y = x * x; return f0 + (max(vec3(shine), f0) - f0) * y * y * x; }
// A mirror image of the Sun is far beyond what a picture holds. It ends at a calm white.
vec3 calm(vec3 c) { float m = max(c.r, max(c.g, c.b)); return c / (1. + m * .22); }
// The added light: two wide lamps high on the dark side, a weaker one from the side. None of them exists. They are kept
// far below the Sun and without a small bright spot, so that nothing on this side looks like sunlight.
vec3 softly(vec3 r, float a2) {
  float b = .5 / max(a2, .002), c = dot(r, uFill) - 1.; vec3 wide = vec3(6., 28., 4.), k = wide * b / (wide + b);
  vec3 s = k / wide * exp(k * vec3(c, c, dot(r, uSide) - 1.));
  return uSoft * (vec3(1., .985, .96) * (.75 * s.x + .5 * s.y) + vec3(.84, .92, 1.) * .42 * s.z + .016);
}
vec3 even(vec3 n) {
  return uSoft * (vec3(1., .985, .96) * .5 * max(0., .4 + .6 * dot(n, uFill)) + vec3(.84, .92, 1.) * .24 * max(0., .4 + .6 * dot(n, uSide)) + .012);
}
`;

const PART_VERTEX = `
attribute vec4 normal4, along4;
attribute vec2 foil;
attribute float kind;
uniform vec4 uScatter[${KINDS.length}], uMirror[${KINDS.length}];
uniform vec2 uTile[${KINDS.length}];
varying vec3 vAt, vNormal, vAlong;
varying vec2 vFoil, vRim;
flat varying vec4 vScatter, vMirror;
flat varying vec2 vTile;
void main() {
  int k = int(kind + .5);
  vScatter = uScatter[k]; vMirror = uMirror[k]; vTile = uTile[k];
  vAt = position; vNormal = normal4.xyz; vAlong = along4.xyz; vFoil = foil; vRim = vec2(normal4.w * .127, along4.w);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const PART_FRAGMENT = `${LIGHT}
${FOIL_GLSL}
uniform sampler2D uFoil;
varying vec3 vNormal, vAlong;
varying vec2 vFoil, vRim;
flat varying vec4 vScatter, vMirror;
flat varying vec2 vTile;
void main() {
  vec3 n0 = normalize(vNormal), t = normalize(vAlong - n0 * dot(n0, vAlong)), b = cross(n0, t);
  vec3 v = normalize(uEye - vAt), scatter = vScatter.rgb, mirror = vMirror.rgb;
  float rough = vScatter.a, open = vRim.y, flip = gl_FrontFacing ? 1. : -1.;

  // Creases at two scales, turned against each other. What a pixel cannot show goes into the roughness.
  const mat2 turned = mat2(.8, .6, -.6, .8);
  vec2 at = vFoil / vTile;
  vec3 one = saltFoil(uFoil, at), two = saltFoil(uFoil, turned * at * 2.63 + .37);
  float rim = max(fwidth(vRim.x), 1e-5);
  // A strip of tape, 26 mm wide, closes the border of every piece of foil. It lies flatter.
  float tape = clamp((.026 - vRim.x) / rim + .5, 0., 1.);
  float depth = vMirror.a * (1. - .55 * tape);
  vec2 slope = depth * (.78 * one.xy + .62 * two.xy * turned) * vec2(1., vTile.x / vTile.y);
  float hidden = depth * depth * (.61 * one.z + .39 * two.z);
  vec3 n = normalize(n0 - slope.x * t - slope.y * b) * flip; n0 *= flip;
  vec3 dx = dFdx(vNormal), dy = dFdy(vNormal);
  float a2 = clamp(rough * rough * rough * rough + hidden + min(.5 * (dot(dx, dx) + dot(dy, dy)), .12), .0003, 1.);
  // Seen from inside, every blanket is dull silver.
  if (flip < 0.) { scatter = vec3(.10); mirror = vec3(.35); a2 = max(a2, .2); }

  float nv = max(dot(n, v), .04), shine = 1. - rough;
  float lit = sunAt(vAt) * smoothstep(0., .05, dot(n0, uSun)), nl = max(dot(n, uSun), 0.);
  vec3 h = between(v);
  vec3 light = SUNLIGHT * lit * nl * (scatter * .31831 + fresnel(mirror, max(dot(v, h), 0.), shine) * ggx(max(dot(n, h), 0.), max(nl, .02), nv, a2));

  vec3 r = reflect(-v, n), around = softly(r, a2);
  if (flip < 0.) {
    // Between the blankets the added light comes in from the rim.
    around = uSoft * vec3(.30, .30, .31) * exp(1.6 * min(outline(vAt.xz), 0.)); open = step(vAt.y, .5);
  } else if (vAt.y > .04) {
    float a = sqrt(a2), from = length(vAt.xz), level = max(length(r.xz), 1e-3);
    // The silver shield as a mirror below tent and body.
    float below = (1. - smoothstep(-.12 - a, .05 + a, r.y)) * step(from, 1.75);
    vec2 meets = vAt.xz + r.xz / max(-r.y, .08) * (vAt.y - .25);
    around = mix(around, .8 * softly(vec3(r.x, -r.y, r.z), .3) * smoothstep(1.4, 3., length(meets)), below * (1. - smoothstep(4.6, 5.4, length(meets))));
    // The dark tent in the foil of the shield, as a soft shade. Sharp in every crease it would look like spilt ink.
    vec3 q = reflect(-v, normalize(mix(n0, n, .5))); level = max(length(q.xz), 1e-3);
    vec2 d = q.xz / level; float along = -dot(vAt.xz, d), off = sqrt(max(from * from - along * along, 0.));
    float far = max(along - 1.2, 0.), blur = .2 + far * (a + .16), top = vAt.y + far * q.y / level;
    around *= 1. - .8 * step(1.75, from) * step(0., along) * (1. - smoothstep(1.5 - blur, 1.5 + blur, off)) * (1. - smoothstep(3.35 - blur, 3.5 + blur, top));
  } else {
    // Towards the Sun the shield hides the added light. Its own bright side lights whatever stands in front of it.
    around *= .06; open *= vAt.y < -.004 ? 1. : .5;
    light += (scatter + .35 * mirror) * vec3(.62, .45, .26) * .55 * max(0., .5 + .5 * n.y) * step(vAt.y, -.004);
  }
  light += open * (fresnel(mirror, nv, shine * .5) * around + scatter * even(n) * step(.04, vAt.y));

  // The seam between two pieces: a dark line of 7 mm, by its share of the pixel.
  float seam = clamp((min(vRim.x + .5 * rim, .0035) - max(vRim.x - .5 * rim, -.0035)) / rim, 0., 1.);
  light *= (1. - .82 * seam) * (1. + .10 * tape);
  gl_FragColor = vec4(calm(light), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const CELL_VERTEX = `
attribute vec3 cell;
varying vec3 vAt;
varying vec2 vCell;
flat varying float vFace;
void main() {
  vAt = position; vCell = cell.xy; vFace = cell.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const SMALL = [...THRUSTERS.map(p => [p[0], p[2], .036, .125]), ...SENSORS.map(p => [p[0], p[2], .042, .056])];
const [PU, PV] = GAIA.pitch, HALF_U = PU * GAIA.columns / 2, HALF_V = PV * GAIA.rows / 2;
const CELL_FRAGMENT = `${LIGHT}
${FOIL_GLSL}
uniform sampler2D uRing;
uniform vec4 uSmall[${SMALL.length}];
varying vec2 vCell;
flat varying float vFace;
const vec2 PITCH = ${vec([PU, PV])};
// Lines closer than about three pixels crawl over each other when the spacecraft turns. They end in their mean tone.
float fine(float x, float period, float width, float w) { return mix(saltLines(x, period, width, w), width / period, smoothstep(.2, .42, w / period)); }
float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
void main() {
  vec2 w = vec2(length(vec2(dFdx(vCell.x), dFdy(vCell.x))), length(vec2(dFdx(vCell.y), dFdy(vCell.y)))) + 1e-6;
  vec2 grid = vCell / PITCH, id = floor(grid), share = w / PITCH;
  float blur = smoothstep(.2, .42, max(share.x, share.y)), on, bus = 0., lit = sunAt(vAt);
  vec2 lean = uSun.xz / max(-uSun.y, .05);
  if (vFace < 7.5) {
    vec2 inside = clamp((${vec([HALF_U, HALF_V])} - abs(vCell)) / w + .5, 0., 1.);
    on = inside.x * inside.y;
    // Golden collectors above the first and below the last row.
    float row = abs(vCell.y) - ${num(HALF_V + .013)};
    bus = clamp((.0045 - abs(row)) / w.y + .5, 0., 1.) * min(1., .009 / w.y) * fine(vCell.x - .5 * PITCH.x, PITCH.x, .046, w.x) * inside.x;
  } else {
    vec2 size = vec2(${num(3 * RING_TILE)}, ${num(RING_TILE)}), shift = vec2(${num(RING_TILE)} * (vFace - 8.) + ${num(RING_TILE / 2)}, 0.);
    // The number of the cell jumps at its border, so the level of the map is given.
    on = mix(textureLod(uRing, (id + .5 + shift) / size, 0.).r, texture2D(uRing, (grid + shift) / size).r, blur);
    // Shadows of the thrusters and the Sun sensors.
    float span = length(lean); vec2 d = lean / span;
    for (int i = 0; i < ${SMALL.length}; i++) {
      vec2 q = uSmall[i].xy - vAt.xz; float along = dot(q, d);
      lit *= 1. - step(0., along) * (1. - smoothstep(-.004, .004, max(abs(q.x * d.y - q.y * d.x) - uSmall[i].z, along - uSmall[i].w * span)));
    }
  }
  float tone = hash(vec3(id, vFace + 3.));
  vec3 lean3 = vec3(hash(vec3(id.yx, vFace + 9.)) - .5, 0., hash(vec3(id, vFace + 17.)) - .5) * .02 * on;
  vec3 n = normalize(vec3(0., -1., 0.) + lean3 * (1. - blur)), v = normalize(uEye - vAt), h = between(v);

  // Thin lines between the cells, three short connections on every row and a pale corner on every cell.
  float gap = 1. - (1. - fine(vCell.x, PITCH.x, .0011, w.x)) * (1. - fine(vCell.y, PITCH.y, .0015, w.y));
  float tie = fine(vCell.x - PITCH.x / 6., PITCH.x / 3., .0085, w.x) * fine(vCell.y, PITCH.y, .0028, w.y);
  float spot = fine(vCell.x - .0045, PITCH.x, .0055, w.x) * fine(vCell.y - .0045, PITCH.y, .0055, w.y);
  float silver = min(1., tie + spot) * on;
  vec3 glass = mix(vec3(.0060, .0078, .0180), vec3(.0105, .0135, .0290), mix(tone, .5, blur));
  vec3 scatter = mix(vec3(.013), mix(glass, vec3(.030, .029, .028), gap), on);
  scatter = mix(scatter, vec3(.42, .42, .41), silver); scatter = mix(scatter, vec3(.42, .25, .07), bus);

  float nl = max(-uSun.y, 0.), nv = max(dot(n, v), .04), vh = max(dot(v, h), 0.), nh = max(dot(n, h), 0.);
  // The glass on the cells is almost a mirror, with the spread of the cells added once they are too small to see.
  vec3 cover = fresnel(mix(vec3(.04), vec3(.034, .040, .062), on), vh, .9) * ggx(nh, nl, nv, mix(.03, .0016 + .0001 * blur, on));
  vec3 thread = vec3(.8, .78, .74) * ggx(nh, nl, nv, .05);
  vec3 light = SUNLIGHT * lit * nl * (scatter * .31831 + mix(cover, thread, max(silver, bus)));
  gl_FragColor = vec4(calm(light) * step(v.y, 0.), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function* buffers(shape) {
  const geometry = new T.BufferGeometry(), bytes = list => {
    const out = new Int8Array(list.length);
    for (let i = 0; i < out.length; i++) out[i] = Math.round(127 * Math.max(-1, Math.min(1, list[i])));
    return new T.BufferAttribute(out, 4, true);
  };
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(shape.place), 3));
  geometry.setAttribute('normal4', bytes(shape.normal));
  yield;
  geometry.setAttribute('along4', bytes(shape.along));
  yield;
  geometry.setAttribute('foil', new T.BufferAttribute(new Float32Array(shape.foil), 2));
  geometry.setAttribute('kind', new T.BufferAttribute(new Uint8Array(shape.kind), 1));
  yield;
  // The shape is built from the sunlit blanket up to the roof. The same triangles follow once more from the roof down.
  // Drawn from the side of the eye, the near parts come first and foil behind them is not computed.
  const all = shape.index.length, index = new Uint16Array(2 * all);
  index.set(shape.index);
  for (let i = 0; i < all; i += 3) for (let k = 0; k < 3; k++) index[2 * all - 3 - i + k] = index[i + k];
  geometry.setIndex(new T.BufferAttribute(index, 1)).setDrawRange(0, all);
  return geometry;
}
function cellBuffers({ place, cell, index }) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(place), 3));
  geometry.setAttribute('cell', new T.BufferAttribute(new Float32Array(cell), 3));
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(index), 1));
  return geometry;
}

/**
 * The spacecraft. `root` is one unit wide with +Y as spin axis and -Y towards the Sun, `sun` the direction to the Sun
 * in the frame of the scene. `soft` is the strength of the added light on the dark side. A `lean` device gets a smaller map
 * of creases and no smooth edges, which need a target of their own: `smooth` and `picture` are then null.
 */
export const createGaiaCraft = options => drainBake(craftSteps(options));
/** The same while the film runs: it takes a few hundred milliseconds in all, with a pause for the page every five. */
export const buildGaiaCraft = options => bakeInSlices(craftSteps(options));
/** The same as a generator. No step takes longer than a small part of a picture. */
export function* craftSteps({ sun, soft = .36, lean = false }) {
  const cells = yield* ringSteps(), shapes = [];
  for (const detail of [0, 1, 2]) {
    shapes.push([yield* buffers(yield* shapeSteps(detail)), cellBuffers(cellShape(detail))]);
    yield;
  }
  const foil = yield* foilMapSteps({ size: lean ? 256 : 512 });
  yield;
  const ring = new T.DataTexture(cells.data, cells.width, cells.height, T.RedFormat, T.UnsignedByteType);
  ring.name = 'Gaia ring cells'; ring.minFilter = T.LinearMipmapLinearFilter; ring.magFilter = T.LinearFilter;
  ring.generateMipmaps = true; ring.needsUpdate = true;

  // The added light comes from the dark side, a little from above and from the side.
  const away = sun.clone().negate(), side = new T.Vector3(0, 1, 0).cross(sun).normalize(), up = sun.clone().cross(side);
  const fill = away.clone().multiplyScalar(.62).addScaledVector(up, .7).addScaledVector(side, .35).normalize();
  const flank = away.clone().multiplyScalar(.35).addScaledVector(up, .1).addScaledVector(side, -.93).normalize();
  const shared = {
    uSun: { value: new T.Vector3() }, uFill: { value: new T.Vector3() }, uSide: { value: new T.Vector3() },
    uEye: { value: new T.Vector3() }, uSoft: { value: soft }
  };
  const look = KINDS.map(name => LOOK[name]);
  const parts = new T.ShaderMaterial({
    name: 'Gaia foil and parts', side: T.DoubleSide, vertexShader: PART_VERTEX, fragmentShader: PART_FRAGMENT,
    uniforms: {
      ...shared, uFoil: { value: foil },
      uScatter: { value: look.map(([c, , rough]) => new T.Vector4(...c, rough)) },
      uMirror: { value: look.map(([, c, , depth]) => new T.Vector4(...c, depth)) },
      uTile: { value: look.map(([, , , , across, along]) => new T.Vector2(across, along)) }
    }
  });
  const glass = new T.ShaderMaterial({
    name: 'Gaia solar cells', vertexShader: CELL_VERTEX, fragmentShader: CELL_FRAGMENT,
    uniforms: { ...shared, uRing: { value: ring }, uSmall: { value: SMALL.map(s => new T.Vector4(...s)) } }
  });

  const root = new T.LOD(), inverse = new T.Matrix4(), triangles = [];
  root.name = 'Gaia spacecraft';
  root.scale.setScalar(METRE);
  root.position.y = -LOW * METRE;
  function aim(renderer, scene, camera) {
    inverse.copy(this.matrixWorld).invert();
    shared.uEye.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
    shared.uSun.value.copy(sun).transformDirection(inverse);
    shared.uFill.value.copy(fill).transformDirection(inverse);
    shared.uSide.value.copy(flank).transformDirection(inverse);
  }
  let above = false; // The eye was last seen on the dark side
  function aimInOrder(renderer, scene, camera) {
    aim.call(this, renderer, scene, camera);
    const { y } = shared.uEye.value, all = this.geometry.index.count / 2;
    if (Math.abs(y) > BESIDE) above = y > 0;
    this.geometry.setDrawRange(above ? all : 0, all);
  }
  const geometries = [], meshes = [];
  for (const [detail, [solid, flat]] of shapes.entries()) {
    const level = new T.Group();
    level.name = `Gaia detail ${detail}`;
    const pair = [[solid, parts], [flat, glass]];
    triangles.push(pair.reduce((sum, [g]) => sum + Math.min(g.index.count, g.drawRange.count) / 3, 0));
    for (const [geometry, material] of pair) {
      const mesh = new T.Mesh(geometry, material);
      mesh.name = material.name; mesh.onBeforeRender = material === parts ? aimInOrder : aim;
      geometries.push(geometry); meshes.push(mesh); level.add(mesh);
    }
    root.addLevel(level, 0, .05);
  }
  // The rest of the picture has no multisampling. The rims of the spacecraft get it on their own. The sky lies behind
  // this picture, orbits and lines of sight are drawn after it.
  const smooth = lean ? null : new SmoothEdges(root, { bounds: new T.Sphere(new T.Vector3(0, .6, 0), 5.25), order: -9 });
  let scale = 0, gone = false;
  return {
    root, triangles, cells: cells.count, uniforms: shared, smooth, picture: smooth?.picture ?? null,
    // Distances of the levels follow the size at which the spacecraft is drawn.
    fit(size) {
      if (size === scale) return;
      scale = size;
      root.levels[1].distance = NEAR * METRE * size; root.levels[2].distance = MIDDLE * METRE * size;
    },
    dispose() {
      if (gone) return; // Other spacecraft may still share the foil
      gone = true;
      smooth?.dispose(); root.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      parts.dispose(); glass.dispose(); ring.dispose(); releaseFoilMap(foil);
    }
  };
}

// A line of sight is a pale bar with the cross-section of the main mirror. Its light is the length that the eye looks
// through it, so it has no surface, no rim and no core.
const SIGHT_VERTEX = `
varying vec3 vAt;
void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const SIGHT_FRAGMENT = `
precision highp float;
uniform vec3 uColor, uEye, uHalf;
uniform float uFade;
varying vec3 vAt;
void main() {
  vec3 d = normalize(vAt - uEye), k = 1. / (d + vec3(equal(d, vec3(0.))) * 1e-6);
  vec3 a = (-uHalf - uEye) * k, b = (uHalf - uEye) * k, lo = min(a, b), hi = max(a, b);
  float from = max(max(lo.x, max(lo.y, lo.z)), 0.), to = min(hi.x, min(hi.y, hi.z)), span = max(to - from, 0.);
  float s = clamp((uEye.z + d.z * .5 * (from + to)) / uHalf.z * .5 + .5, 0., 1.);
  // It fades towards the eye, so that it never lies over the spacecraft like fog.
  float light = .55 * (1. - exp(-span * .76)) * smoothstep(1.5, 16., .5 * (from + to)) * (1. - s) * (1. - s) * smoothstep(0., .015, s) * uFade;
  if (light < .0005) discard;
  gl_FragColor = vec4(uColor * light, 0.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The two directions in which Gaia looked, 106.5 degrees apart, from the openings of the tent. */
export function createSightLines({ first, second, line }) {
  const group = new T.Group(), fade = { value: 0 }, own = [], half = new T.Vector3(GAIA.mirror[0] / 2, GAIA.mirror[1] / 2, REACH / 2);
  group.name = 'Gaia lines of sight';
  group.scale.setScalar(METRE);
  group.position.y = craftHeight(GAIA.openingY);
  const bar = new T.BoxGeometry(2 * half.x, 2 * half.y, 2 * half.z), inverse = new T.Matrix4(), turn = GAIA.angle / 2 * Math.PI / 180;
  own.push(bar);
  for (const [i, color] of [first, second].entries()) {
    const eye = new T.Vector3(), material = new T.ShaderMaterial({
      name: `Gaia line of sight ${i + 1}`, transparent: true, depthWrite: false, side: T.BackSide, blending: T.CustomBlending,
      blendSrc: T.OneFactor, blendDst: T.OneFactor, vertexShader: SIGHT_VERTEX, fragmentShader: SIGHT_FRAGMENT,
      uniforms: { uColor: { value: new T.Color(color).lerp(new T.Color(line), .25).multiplyScalar(.38) }, uEye: { value: eye }, uHalf: { value: half }, uFade: fade }
    });
    const mesh = new T.Mesh(bar, material), azimuth = i ? -turn : turn, start = GAIA.tent - .05 + half.z;
    mesh.name = material.name; mesh.renderOrder = 20;
    mesh.rotation.y = azimuth; mesh.position.set(Math.sin(azimuth) * start, 0, Math.cos(azimuth) * start);
    mesh.onBeforeRender = function (renderer, scene, camera) {
      eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(this.matrixWorld).invert());
    };
    own.push(material); group.add(mesh);
  }
  // The angle between them as a fine arc with a short stroke at both ends.
  const radius = 12.6, arc = Array.from({ length: 73 }, (_, i) => turn * (i / 36 - 1)).flatMap(a => [Math.sin(a) * radius, 0, Math.cos(a) * radius]);
  const strokes = [-turn, turn].flatMap(a => [radius - .9, radius + .9].flatMap(r => [Math.sin(a) * r, 0, Math.cos(a) * r]));
  const thin = new T.ShaderMaterial({
    name: 'Gaia angle between the lines of sight', transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uColor: { value: new T.Color(line) }, uFade: fade },
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uColor; uniform float uFade;
void main() {
  gl_FragColor = vec4(uColor, .17 * uFade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  own.push(thin);
  const angle = [];
  for (const [Line, points] of [[T.Line, arc], [T.LineSegments, strokes]]) {
    const drawn = steadyLine(new Line(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(points), 3)), thin));
    drawn.renderOrder = 20; own.push(drawn.geometry); group.add(drawn); angle.push(drawn);
  }
  return {
    group,
    /** The angle between the two lines of sight. The Story film leaves it out. */
    set arc(on) { for (const line of angle) line.visible = on; },
    set(value) { fade.value = Math.max(0, Math.min(1, value)); group.visible = fade.value > .001; },
    dispose() { group.removeFromParent(); for (const item of own) item.dispose(); }
  };
}
