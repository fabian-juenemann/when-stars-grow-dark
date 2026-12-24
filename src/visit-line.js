// The real visits of Gaia to one star as points of light in space, in the order in which they were made.
// Height is the measured brightness. The spacing is the order, not the time between two visits.
import * as T from 'three';

export function createVisitLine(curve, { deepest = null } = {}) {
  const n = curve.flux_g.length, position = new Float32Array(3 * n), step = new Float32Array(n), kind = new Float32Array(n);
  const sorted = [...curve.flux_g].sort((a, b) => a - b), level = sorted[n >> 1];
  let deep = 0;
  for (let i = 1; i < n; i++) if (curve.flux_g[i] < curve.flux_g[deep]) deep = i;
  // The visit just before the deepest one on the same day belongs to the event.
  const start = deep > 0 && curve.t_day[deep] - curve.t_day[deep - 1] < .2 ? deep - 1 : deep;
  // So does the one just after it, if the star was still fainter by a tenth.
  const last = deep < n - 1 && curve.t_day[deep + 1] - curve.t_day[deep] < .2 && curve.flux_g[deep + 1] < .9 * level ? deep + 1 : deep;
  for (let i = 0; i < n; i++) {
    position[3 * i] = i / (n - 1) - .5;
    position[3 * i + 1] = curve.flux_g[i] / level - 1;
    step[i] = i < start ? i / start : i === deep ? 2 : i === start ? 1.5 : i === last ? 2.4 : 3 + (i - last) / Math.max(1, n - 1 - last);
    kind[i] = i >= start && i <= last ? 1 : 0;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(position, 3));
  geometry.setAttribute('step', new T.BufferAttribute(step, 1));
  geometry.setAttribute('kind', new T.BufferAttribute(kind, 1));
  const material = new T.ShaderMaterial({
    name: 'Visits of Gaia', transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
    uniforms: { before: { value: 0 }, shallow: { value: 0 }, deep: { value: 0 }, back: { value: 0 }, after: { value: 0 }, height: { value: 1 }, fall: { value: 1 }, light: { value: 1 }, size: { value: 1 }, span: { value: new T.Vector2(1, 1) } },
    vertexShader: `
      attribute float step, kind;
      uniform float before, shallow, deep, back, after, height, size, light; uniform vec2 span;
      varying float vLight, vNew, vKind;
      void main() {
        // How long ago the visit was made, 0 while it is still to come.
        float made = step < 1.01 ? smoothstep(step, step + .035, before * 1.036) : step < 1.6 ? shallow : step < 2.2 ? deep : step < 2.5 ? back : smoothstep(step - 3., step - 2.94, after * 1.061);
        float age = step < 1.01 ? (before * 1.036 - step) * 9. : step < 2.5 ? made : (after - step + 3.) * 9.;
        vNew = made * exp(-3. * max(0., age)); vKind = kind; vLight = made * light;
        vec3 p = vec3(position.x * span.x, position.y * span.y, 0.);
        // The visits of the dark day fall from the line of all the others to their measured value.
        if (kind > .5) p.y *= made;
        vec4 view = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(height * size * (1. + 1.4 * vNew + .5 * kind) / max(.05, -view.z), 2., 90.);
        if (made < .004 || view.z > -.05) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `
      varying float vLight, vNew, vKind;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float core = exp(-r * r * 26.), halo = exp(-r * r * 4.5) * (1. - smoothstep(.7, 1., r));
        vec3 warm = mix(vec3(1., .86, .62), vec3(1., .62, .30), vKind * .7);
        vec3 c = mix(warm, vec3(1.), core) * (core * 1.5 + halo * (.22 + .8 * vNew));
        gl_FragColor = vec4(c * vLight, 1.);
      }`
  });
  const points = new T.Points(geometry, material);
  points.name = 'Visits of Gaia to one star'; points.frustumCulled = false; points.renderOrder = 60;
  return { points, material, visits: n, event: [start, deep, last], place: i => (i / (n - 1) - .5), dispose() { geometry.dispose(); material.dispose(); } };
}
