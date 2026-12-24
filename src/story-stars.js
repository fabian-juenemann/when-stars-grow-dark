// The stars with a spoken story, as gold points in the sky. They stand where Gaia measured them. Only the gold is a sign: this star tells
// its story. Two of these points never touch. From far away only some of them glow, and more turn gold on the way in.
import * as T from 'three';

/** How near two gold points may come on the screen, in CSS pixels: a glowing one keeps its light down to the first, a new one needs the second. */
export const GAP = [11, 14];
const FADE = .35;

/**
 * Chooses the stars that glow. points: the stars on the screen, best first, each with id, x and y. was: the ids that glow already. They
 * go first, so that nothing flickers while the view moves.
 */
export function chooseGold(points, was, [stay, come] = GAP) {
  const gold = [], free = (p, gap) => gold.every(q => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 >= gap * gap);
  for (const p of points) if (was.has(p.id) && free(p, stay)) gold.push(p);
  for (const p of points) if (!was.has(p.id) && free(p, come)) gold.push(p);
  return gold;
}

const vertex = `
  attribute vec3 aPosLo;
  attribute float aGlow;
  uniform vec3 uCamHi, uCamLo;
  uniform float uPixel, uOpacity; // uPixel: device pixels in one CSS pixel
  varying float vGlow;
  void main() {
    vGlow = aGlow * uOpacity;
    vec3 at = mat3(viewMatrix) * ((position - uCamHi) + (aPosLo - uCamLo));
    if (vGlow < .004 || at.z >= 0.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
    gl_PointSize = 15. * uPixel;
    gl_Position = projectionMatrix * vec4(at, 1.);
  }
`;
// A small bright disc, a soft ring of gold around it and a dark ground below both. Without the ground it would be lost in front of the bulge.
const fragment = `
  varying float vGlow;
  void main() {
    float r = length(gl_PointCoord - .5) * 15.;
    if (r > 7.5) discard;
    float core = 1. - smoothstep(1.9, 3.1, r), halo = (1. - smoothstep(2.6, 6.2, r)) * .34;
    vec3 light = mix(vec3(1., .56, .09) * halo, vec3(1., .74, .33), core);
    float ground = max(core, .62 * (1. - smoothstep(3.4, 7.4, r)));
    gl_FragColor = vec4(light, ground) * vGlow;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** split: a coordinate as its large and its small part, as the other stars of the map use it. */
export function createStoryStars(scene, split) {
  const material = new T.ShaderMaterial({ name: 'Stars that tell their story', vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    uniforms: { uCamHi: { value: new T.Vector3() }, uCamLo: { value: new T.Vector3() }, uPixel: { value: 1 }, uOpacity: { value: 0 } } });
  let points = null, rows = [], glow = null, gold = new Set(), last = 0, fading = false;
  function clear() { if (points) { scene.remove(points); points.geometry.dispose(); points = null; } rows = []; gold = new Set(); }
  return {
    /** entries: the stars of the map with their place. Those with a story carry their rank for the names in caseObj.story. */
    fill(entries) {
      clear();
      rows = entries.filter(e => e.caseObj.story >= 0).sort((a, b) => a.caseObj.story - b.caseObj.story);
      if (!rows.length) return;
      const large = new Float32Array(rows.length * 3), small = new Float32Array(rows.length * 3);
      rows.forEach((e, i) => [e.x, e.y, e.z].forEach((v, k) => { [large[i * 3 + k], small[i * 3 + k]] = split(v); }));
      glow = new T.BufferAttribute(new Float32Array(rows.length), 1);
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.BufferAttribute(large, 3));
      geometry.setAttribute('aPosLo', new T.BufferAttribute(small, 3));
      geometry.setAttribute('aGlow', glow);
      points = new T.Points(geometry, material);
      points.name = material.name; points.frustumCulled = false; points.visible = false; points.renderOrder = 10006;
      scene.add(points);
    },
    get count() { return rows.length; },
    /** Some point is still turning gold or losing its light. */
    get fading() { return fading; },
    isGold: id => gold.has(id),
    /** seen: the projected stars of this moment, or an empty list where no star is offered. Each gets its mark gold. Returns the gold ones, best first. */
    choose(seen, now) {
      if (!seen.length && !points?.visible) { gold.clear(); fading = false; last = now; return []; }
      const told = seen.filter(p => { p.gold = false; return p.visible && p.caseObj.story >= 0; }).sort((a, b) => a.caseObj.story - b.caseObj.story);
      const chosen = chooseGold(told, gold);
      for (const p of chosen) p.gold = true;
      gold = new Set(chosen.map(p => p.id));
      if (!points) return chosen;
      const step = Math.min(.1, Math.max(0, now - last)) / FADE, light = glow.array; let changed = false, shown = false;
      last = now;
      rows.forEach((e, i) => {
        const aim = gold.has(e.id) ? 1 : 0, next = light[i] + Math.max(-step, Math.min(step, aim - light[i]));
        if (next !== light[i]) { light[i] = next; changed = true; }
        shown ||= next > 0;
      });
      if (changed) glow.needsUpdate = true;
      fading = changed;
      points.visible = shown;
      return chosen.sort((a, b) => a.caseObj.story - b.caseObj.story);
    },
    camera(high, low, pixel, opacity) { const u = material.uniforms; u.uCamHi.value.copy(high); u.uCamLo.value.copy(low); u.uPixel.value = pixel; u.uOpacity.value = opacity; },
    dispose() { clear(); material.dispose(); }
  };
}
