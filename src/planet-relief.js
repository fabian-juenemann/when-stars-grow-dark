// Relief and long shadows on Mars and the Moon, from measured heights.
//
// A place on the ground sees the Sun rise at one point of its horizon and set at another. Both follow from the
// latitude of the Sun on that body, and the scene keeps this latitude while the body turns. So the height of the
// real horizon at sunrise and at sunset is worked out once per visit. A frame then needs a single texture read.
//
//   1. MERGE_GLSL   packed picture -> heights in kilometres (R16F)
//   2. BAKE_GLSL    heights -> slope east, slope north, horizon at sunrise, horizon at sunset (RGBA16F, mip chain)
//   3. RELIEF_GLSL  the function for the material of the body
//
// scripts/relief-cpu.mjs repeats 2 and 3 in JavaScript. The tests compare that copy with a dense march to the Sun.
import * as T from 'three';
import { attempt, twice } from './optional-asset.js';
import { RELIEF, SUN_DISC, WIDTH, HEIGHT, ROWS, BASE_WIDTH, BASE_HEIGHT } from './relief-format.js';

export const BAKE = { samples: 28, first: .75, growth: 1.18, rounds: 2, soft: .006, blend: .12 };
// A body asks for its heights when the visitor stays within this many radii for a second. A flight to another planet
// only passes. The heights then show over this many milliseconds.
// A change of light without any movement suits visitors who asked for less motion, too.
const NEAR = 40, STAY = 1000, FADE = 1200;

const VERTEX = `
  in vec3 position;
  out vec2 vMap;
  void main() { vMap = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }
`;

// The picture arrives unflipped, without colour conversion and with nearest filtering. Row 0 is the north.
export const MERGE_GLSL = `
  precision highp float;
  precision highp int;
  precision highp sampler2D;
  uniform sampler2D uPacked;
  uniform vec4 uRange; // low, high and span in metres, 1 / power
  out vec4 result;
  float level(int x, int y) { return floor(texelFetch(uPacked, ivec2(x, y), 0).r * 255. + .5); }
  float base(int x, int y) {
    x = (x + ${BASE_WIDTH}) % ${BASE_WIDTH};
    int across = ${WIDTH / BASE_WIDTH};
    return mix(uRange.x, uRange.y, level(x + (y % across) * ${BASE_WIDTH}, ${HEIGHT} + y / across) / 255.);
  }
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    int row = ${HEIGHT - 1} - at.y;
    vec2 g = (vec2(at.x, row) + .5) * ${(BASE_WIDTH / WIDTH).toFixed(6)} - .5;
    g.y = clamp(g.y, 0., ${BASE_HEIGHT - 1}.);
    int i = int(floor(g.x)), j = min(${BASE_HEIGHT - 2}, int(floor(g.y)));
    vec2 f = g - vec2(i, j);
    float low = mix(mix(base(i, j), base(i + 1, j), f.x), mix(base(i, j + 1), base(i + 1, j + 1), f.x), f.y);
    float t = max(-1., (level(at.x, row) - 128.) / 127.);
    result = vec4((low + sign(t) * pow(abs(t), uRange.w) * uRange.z) * .001, 0., 0., 1.);
  }
`;

export const BAKE_GLSL = `
  precision highp float;
  precision highp int;
  precision highp sampler2D;
  uniform sampler2D uHeight;  // kilometres
  uniform vec2 uCell;         // one pixel of the result in map coordinates
  uniform float uRadius;      // kilometres
  uniform float uSunLatitude; // radians
  in vec2 vMap;
  out vec4 result;
  const float TURN = 6.28318531, HALF_TURN = 3.14159265;
  vec2 place(vec3 q) { return vec2(atan(q.z, 1.e-8 - q.x) / TURN, .5 + asin(clamp(q.y, -1., 1.)) / HALF_TURN); }
  float height(vec2 uv) { return textureLod(uHeight, uv, 0.).r; }
  // Highest direction to the ground along a great circle, as an angle above the horizontal.
  float horizon(vec3 up, vec3 ahead, float eye) {
    float best = -1., s = ${(BAKE.first * 2 * Math.PI / WIDTH).toFixed(8)};
    for (int i = 0; i < ${BAKE.samples}; i++) {
      float r = uRadius + height(place(up * cos(s) + ahead * sin(s)));
      best = max(best, (r * cos(s) - eye) / (r * sin(s)));
      s *= ${BAKE.growth.toFixed(3)};
    }
    return atan(best);
  }
  void main() {
    float a = vMap.x * TURN, lat = (vMap.y - .5) * HALF_TURN, c = cos(lat);
    vec3 up = vec3(-cos(a) * c, sin(lat), sin(a) * c), east = vec3(sin(a), 0., cos(a)), north = cross(up, east);
    float ground = TURN * uRadius;
    float slopeEast = (height(vMap + vec2(uCell.x, 0.)) - height(vMap - vec2(uCell.x, 0.))) / (2. * uCell.x * ground * max(c, .02));
    float slopeNorth = (height(vMap + vec2(0., uCell.y)) - height(vMap - vec2(0., uCell.y))) / (uCell.y * ground);
    float eye = uRadius + height(vMap);
    vec2 edge = vec2(0.);
    for (int k = 0; k < 2; k++) {
      float side = k == 0 ? 1. : -1., h = 0.;
      // The Sun moves along its daily circle while it climbs to the real horizon. Follow it.
      for (int i = 0; i < ${BAKE.rounds}; i++) {
        float co = clamp((sin(h) - sin(lat) * sin(uSunLatitude)) / max(.0001, c * cos(uSunLatitude)), -1., 1.);
        vec2 way = vec2(side * cos(uSunLatitude) * sqrt(1. - co * co), c * sin(uSunLatitude) - sin(lat) * cos(uSunLatitude) * co);
        way = length(way) < .0001 ? vec2(side, 0.) : normalize(way);
        h = horizon(up, east * way.x + north * way.y, eye);
      }
      if (k == 0) edge.x = h; else edge.y = h;
    }
    result = vec4(slopeEast, slopeNorth, edge);
  }
`;

// The function for the material. All vectors share one frame, any frame. It stands in front of main().
//   q     unit vector to the point in the frame of the body, shift the turn of its map
//   up    unit normal of the smooth body, pole its north pole, L the unit direction to the Sun
//   disc  angular radius of the Sun in radians
// Returns the normal with the relief in xyz and the visible share of the Sun in w.
export const RELIEF_GLSL = `
  uniform sampler2D uRelief;
  uniform float uReliefShare; // 0 is the look without relief, 1 the full relief
  // Change of the map coordinates for a small step d at q. It has no jump at the date line. Towards a pole the
  // columns of a map crowd together and hold the same ground. Counting all of them would call for a coarse mip
  // level, which blurs the last rows to streaks. So the crowding counts up to eight times.
  vec2 reliefStep(vec3 q, vec3 d) {
    float c = max(.0001, length(q.xz));
    return vec2((q.z * d.x - q.x * d.z) / (c * max(c, .125)) * .15915494, d.y / c * .31830989);
  }
  // Longitude and latitude for each pixel. The coordinates of the mesh bend within its last triangles at a pole.
  vec4 reliefRead(sampler2D map, vec3 q, vec2 shift) {
    vec2 uv = vec2(atan(q.z, 1.e-8 - q.x) * .15915494, .5 + asin(clamp(q.y, -1., 1.)) * .31830989) + shift;
    return textureGrad(map, uv, reliefStep(q, dFdx(q)), reliefStep(q, dFdy(q)));
  }
  vec4 reliefLight(vec3 q, vec2 shift, vec3 up, vec3 pole, vec3 L, float disc) {
    vec4 ground = reliefRead(uRelief, q, shift);
    vec3 east = cross(pole, up);
    east /= max(.02, length(east));
    vec3 north = cross(up, east);
    float climb = asin(clamp(dot(up, L), -1., 1.));
    float edge = mix(ground.w, ground.z, smoothstep(-${BAKE.blend}, ${BAKE.blend}, dot(east, L)));
    float soft = disc + ${BAKE.soft};
    return vec4(normalize(up - east * ground.x - north * ground.y), smoothstep(-soft, soft, climb - edge));
  }
`;

// For planetFragment in scene-solar.js, behind the reading of the colour map, where angular is known.
// Only a body with the define RELIEF asks the relief. The others keep n and an open sky. The scene enlarges the Sun.
// The relief gives it its true angular size, otherwise no crater would throw a clean shadow.
export const RELIEF_PLANET_GLSL = `
    vec3 reliefN = n;
    float reliefSun = 1.;
    #if defined(RELIEF) && defined(HAS_MAP)
      if (uReliefShare > 0.) {
        vec4 ground = reliefLight(normalize(vLocal), vec2(drift + uStart, 0.), n, vec3(0., 1., 0.), L, ${SUN_DISC.mars.toFixed(6)});
        reliefN = normalize(mix(n, ground.xyz, uReliefShare));
        reliefSun = mix(1., ground.w, uReliefShare);
        angular = mix(angular, ${SUN_DISC.mars.toFixed(6)}, uReliefShare);
      }
    #endif`;
// For the material "Approach Moon", where n, baseN, L and angular are known. Its colour map uses q as well.
export const RELIEF_MOON_GLSL = `
        vec3 q = normalize(vLocalN);
        float sunEdge = smoothstep(-angular, angular, dot(baseN, L));
        if (uReliefShare > 0.) {
          vec4 ground = reliefLight(q, vec2(0.), baseN, uPole, L, ${SUN_DISC.moon.toFixed(6)});
          n = normalize(mix(n, ground.xyz, uReliefShare));
          sunEdge = mix(sunEdge, ground.w, uReliefShare);
          angular = mix(angular, ${SUN_DISC.moon.toFixed(6)}, uReliefShare);
        }`;
export const reliefUniforms = () => ({ uRelief: { value: null }, uReliefShare: { value: 0 } });

// Latitude of the Sun on a body, from the direction to the Sun and the north pole in one frame.
export const sunLatitude = (sun, pole) => Math.asin(Math.min(1, Math.max(-1, sun.dot(pole) / (sun.length() * pole.length()))));

const canDraw = renderer => ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some(name => renderer?.extensions?.has(name));

// Works out the relief in small steps, so that no frame carries the whole load. image is the decoded picture.
// Call step() once per frame until ready. Returns null when the device cannot draw to half floats or the picture
// has another size. small halves the result, for phones and weak devices.
export function createRelief(renderer, image, body, latitude, { small = false, strips = small ? 12 : 32 } = {}) {
  const spec = RELIEF[body];
  if (!spec || !image || !canDraw(renderer) || image.width !== WIDTH || image.height !== ROWS) return null;
  // Colour conversion or a flipped row order would spoil the heights.
  const packed = new T.Texture(image);
  Object.assign(packed, { name: body + ' heights, packed', flipY: false, premultiplyAlpha: false, generateMipmaps: false, colorSpace: T.NoColorSpace, minFilter: T.NearestFilter, magFilter: T.NearestFilter, needsUpdate: true });
  const target = (name, format, width, height, mips) => {
    const made = new T.WebGLRenderTarget(width, height, {
      type: T.HalfFloatType, format, depthBuffer: false, stencilBuffer: false, generateMipmaps: mips, wrapS: T.RepeatWrapping, anisotropy: mips ? small ? 2 : 4 : 1,
      minFilter: mips ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter, colorSpace: T.NoColorSpace
    });
    made.texture.name = name;
    return made;
  };
  const width = small ? WIDTH / 2 : WIDTH, height = small ? HEIGHT / 2 : HEIGHT;
  // Without EXT_color_buffer_float only a half float target with four channels is certain to take a drawing. A target that
  // refuses it reports no error here, and flat ground would count as measured.
  const single = renderer.extensions.has('EXT_color_buffer_float') ? T.RedFormat : T.RGBAFormat;
  const heights = target(body + ' heights', single, WIDTH, HEIGHT, false), result = target(body + ' relief', T.RGBAFormat, width, height, true);
  result.texture.mipmapsAutoUpdate = false;
  const pass = (name, fragmentShader, uniforms) => new T.RawShaderMaterial({ name, glslVersion: T.GLSL3, vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const merge = pass('Relief heights', MERGE_GLSL, { uPacked: { value: packed }, uRange: { value: new T.Vector4(spec.low, spec.high, spec.span, 1 / spec.power) } });
  const bake = pass('Relief horizons', BAKE_GLSL, { uHeight: { value: heights.texture }, uCell: { value: new T.Vector2(1 / width, 1 / height) }, uRadius: { value: spec.radius }, uSunLatitude: { value: latitude } });
  const scene = new T.Scene(), camera = new T.Camera(), geometry = new T.PlaneGeometry(2, 2), quad = new T.Mesh(geometry, merge);
  quad.frustumCulled = false;
  scene.add(quad);
  function draw(to, material, from, end) {
    const before = renderer.getRenderTarget(), clear = renderer.autoClear;
    to.scissorTest = true;
    to.scissor.set(0, from, to.width, end - from);
    quad.material = material;
    renderer.autoClear = false;
    try {
      renderer.setRenderTarget(to);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(before);
      renderer.autoClear = clear;
    }
  }
  const steps = [
    () => renderer.initTexture(packed),
    () => { draw(heights, merge, 0, HEIGHT); packed.dispose(); image.close?.(); },
    () => renderer.initRenderTarget(result),
    ...Array.from({ length: strips }, (_, i) => () => {
      // The mip chain is built once, after the last strip has been drawn.
      if (i === strips - 1) result.texture.mipmapsAutoUpdate = true;
      draw(result, bake, Math.round(i * height / strips), Math.round((i + 1) * height / strips));
    })
  ];
  let next = 0, tools = true, disposed = false;
  function dropTools() {
    if (!tools) return;
    tools = false;
    packed.dispose();
    image.close?.();
    for (const o of [heights, merge, bake, geometry]) o.dispose();
  }
  return {
    texture: result.texture,
    steps: steps.length,
    bytes: Math.round(width * height * 8 * 4 / 3),
    get ready() { return next >= steps.length; },
    // Link both programs away from the frame loop, where the browser can.
    async compile() {
      if (!renderer.compileAsync) return;
      const other = new T.Mesh(geometry, bake), before = renderer.getRenderTarget();
      let linked;
      scene.add(other);
      renderer.setRenderTarget(result);
      try { linked = renderer.compileAsync(scene, camera); }
      finally { renderer.setRenderTarget(before); scene.remove(other); }
      await linked;
    },
    step() {
      if (!disposed && next < steps.length) {
        steps[next]();
        next++;
        if (next >= steps.length) dropTools();
      }
      return next >= steps.length;
    },
    dispose() { if (disposed) return; disposed = true; dropTools(); result.dispose(); }
  };
}

// The reliefs of one scene. bodies maps a key of RELIEF to { uniforms, radius, centre, latitude }
// and may add hasMap(). Measured heights over an invented map would claim too much, so such a body waits for its own.
// ask() starts a download, or tries one again that failed. update() belongs in every frame of the scene. Without a
// renderer, the file or the abilities of the device every share stays 0, which is the look without relief.
export function makeReliefs({ renderer, root, closing, bodies, small = false, now = () => performance.now() }) {
  const able = canDraw(renderer) && typeof createImageBitmap === 'function', canvas = renderer?.domElement;
  const entries = Object.entries(bodies).map(([key, body]) => ({ key, ...body, asked: false, stay: 0, pending: null, relief: null, failed: false }));
  const find = key => entries.find(e => e.key === key), lost = () => !!renderer.getContext?.()?.isContextLost();
  let epoch = 0, closed = false, last = 0, visit = new AbortController();
  const leave = () => visit.abort(closing.reason);
  if (closing?.aborted) leave();
  closing?.addEventListener('abort', leave, { once: true });
  async function picture(file, signal) {
    const answer = await fetch(root + file, { signal });
    if (!answer.ok) throw Error('No heights');
    return createImageBitmap(await answer.blob(), { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  }
  async function make(e) {
    const mine = epoch;
    let relief = null;
    try {
      const image = await attempt(twice(signal => picture(RELIEF[e.key].file, signal)), { ms: 45000, closing: visit.signal, drop: image => image.close?.() });
      if (closed || mine !== epoch) { image.close?.(); return; }
      relief = createRelief(renderer, image, e.key, e.latitude, { small });
      if (!relief) { image.close?.(); throw Error('Unexpected picture'); }
      await relief.compile();
      if (closed || mine !== epoch) return relief.dispose();
      e.relief = relief;
    } catch {
      relief?.dispose();
      if (mine === epoch) e.failed = true;
    }
  }
  function ask(key) {
    const e = find(key);
    if (!able || closed || !e || e.relief || e.hasMap?.() === false || lost()) return null;
    e.asked = true;
    e.failed = false;
    if (e.pending) return e.pending;
    const mine = e.pending = make(e).finally(() => { if (e.pending === mine) e.pending = null; });
    return mine;
  }
  // Without any relief until a body is near again. Also the answer to a lost graphics context.
  function release() {
    epoch++;
    // A download on its way would only be thrown away.
    visit.abort();
    visit = new AbortController();
    for (const e of entries) {
      e.uniforms.uReliefShare.value = 0;
      e.uniforms.uRelief.value = null;
      e.relief?.dispose();
      e.relief = e.pending = null;
      e.asked = e.failed = false;
    }
  }
  canvas?.addEventListener?.('webglcontextlost', release);
  return {
    ask, release,
    // The words on the card change halfway through the fade. A saved picture names the source from its first trace.
    shows: key => (find(key)?.uniforms.uReliefShare.value ?? 0) > .5,
    drawn: key => (find(key)?.uniforms.uReliefShare.value ?? 0) > 0,
    get used() { return entries.some(e => e.asked); },
    get bytes() { return entries.reduce((sum, e) => sum + (e.relief?.bytes ?? 0), 0); },
    report: () => entries.map(e => ({ key: e.key, asked: e.asked, failed: e.failed, ready: !!e.relief?.ready, share: e.uniforms.uReliefShare.value })),
    // free is the flight of the visitor. The film passes these bodies small and in full light. It asks for nothing and
    // keeps its own look, even if a visitor has just brought the heights. Back in free flight they fade in again.
    update(eye, free) {
      const time = now(), passed = Math.min(50, Math.max(0, time - last));
      last = time;
      let busy = false;
      for (const e of entries) {
        const { uRelief, uReliefShare } = e.uniforms;
        if (!free) { e.stay = uReliefShare.value = 0; continue; }
        e.stay = eye.distanceTo(e.centre) < NEAR * e.radius ? e.stay + passed : 0;
        if (!e.asked && e.stay >= STAY) void ask(e.key);
        if (!e.relief) continue;
        if (!e.relief.ready) {
          // A map with a hole would show wrong heights. After a failed step this body keeps its plain look until the next visit.
          if (!busy) try { e.relief.step(); } catch { e.relief.dispose(); e.relief = null; e.failed = true; }
          busy = true;
          continue;
        }
        uRelief.value = e.relief.texture;
        if (uReliefShare.value < 1) uReliefShare.value = Math.min(1, uReliefShare.value + passed / FADE);
      }
    },
    dispose() {
      if (closed) return;
      closed = true;
      closing?.removeEventListener('abort', leave);
      canvas?.removeEventListener?.('webglcontextlost', release);
      release();
    }
  };
}
