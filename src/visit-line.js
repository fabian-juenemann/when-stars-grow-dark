// How Gaia measured one star, drawn in space: the star keeps its place, and every look leaves one dot that then moves away to the left.
// The height of a dot is the measured brightness, so the row is straight until the star loses light. The spacing is the order, not the time.
import * as T from 'three';

/** The looks that are shown: some from before the dark day, then those of that day. */
export function chooseVisits(curve, before = 5) {
  const { t_day: day, flux_g: flux } = curve, n = flux.length, sorted = [...flux].sort((a, b) => a - b), level = sorted[n >> 1];
  let deep = 0;
  for (let i = 1; i < n; i++) if (flux[i] < flux[deep]) deep = i;
  // The look just before the deepest one on the same day belongs to the event, and the one just after it, if the star was still fainter by a tenth.
  const start = deep > 0 && day[deep] - day[deep - 1] < .2 ? deep - 1 : deep;
  const last = deep < n - 1 && day[deep + 1] - day[deep] < .2 && flux[deep + 1] < .9 * level ? deep + 1 : deep;
  const from = Math.max(0, start - before);
  return { event: [start, deep, last], values: Array.from({ length: last - from + 1 }, (_, i) => flux[from + i] / level - 1), before: start - from };
}

export function createVisitLine(curve) {
  const { event, values, before } = chooseVisits(curve), n = values.length, deep = values[before + event[1] - event[0]];
  const look = { transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending }, own = [];
  const light = { value: 1 }, size = { value: 1 };
  const keep = o => { own.push(o); return o; };
  const place = new Float32Array(3 * n), shade = new Float32Array(2 * n);
  const dots = keep(new T.BufferGeometry());
  dots.setAttribute('position', new T.BufferAttribute(place, 3)); dots.setAttribute('shade', new T.BufferAttribute(shade, 2));
  const points = new T.Points(dots, keep(new T.ShaderMaterial({ ...look, name: 'Looks of Gaia', uniforms: { light, size },
    vertexShader: `
      attribute vec2 shade; uniform float light, size; varying vec2 vShade;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.); vShade = vec2(shade.x * light, shade.y);
        gl_Position = shade.x < .004 || view.z > -.05 ? vec4(2., 2., 2., 1.) : projectionMatrix * view;
        gl_PointSize = clamp(size * (1. + .35 * shade.y), 4., 60.);
      }`,
    // Flat small discs, so that nobody takes them for stars. A new one is still as white as the star.
    fragmentShader: `
      varying vec2 vShade;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(mix(vec3(1., .72, .33), vec3(1., .95, .86), vShade.y) * (1. - smoothstep(.70, .94, r)) * vShade.x, 1.);
      }` })));
  // One thread joins the dots. It is a ribbon, because a line of one pixel is lost on a fine screen. A second one is the light on its way to Gaia.
  const ribbon = (parts, name, colour) => {
    const geometry = keep(new T.BufferGeometry()), at = new Float32Array(12 * parts), glow = new Float32Array(8 * parts), index = [];
    for (let i = 0; i < parts; i++) index.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 2, 4 * i + 1, 4 * i + 3);
    geometry.setAttribute('position', new T.BufferAttribute(at, 3)); geometry.setAttribute('glow', new T.BufferAttribute(glow, 2)); geometry.setIndex(index);
    const mesh = new T.Mesh(geometry, keep(new T.ShaderMaterial({ ...look, name, side: T.DoubleSide, uniforms: { light, colour: { value: new T.Color(...colour) } },
      vertexShader: 'attribute vec2 glow; varying vec2 vGlow; void main() { vGlow = glow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 colour; uniform float light; varying vec2 vGlow; void main() { float edge = 1. - vGlow.y * vGlow.y; gl_FragColor = vec4(colour * light * vGlow.x * edge * edge, 1.); }' })));
    const a = new T.Vector3(), b = new T.Vector3(), across = new T.Vector3();
    /** One straight part from p to q, `wide` across, with its strength at both ends. */
    mesh.userData.lay = (i, p, q, eye, wide, first, second) => {
      across.subVectors(q, p).cross(a.copy(eye).sub(p)).setLength(wide / 2);
      for (const [k, end, side, strength] of [[0, p, -1, first], [1, p, 1, first], [2, q, -1, second], [3, q, 1, second]]) {
        b.copy(end).addScaledVector(across, side).toArray(at, 12 * i + 3 * k); glow[8 * i + 2 * k] = strength; glow[8 * i + 2 * k + 1] = side;
      }
      geometry.attributes.position.needsUpdate = geometry.attributes.glow.needsUpdate = true;
    };
    return mesh;
  };
  const thread = ribbon(Math.max(1, n - 1), 'Thread of the looks', [.62, .43, .19]), ray = ribbon(1, 'Light on its way to Gaia', [1, .93, .80]);
  // The star itself. It always faces the camera and loses as much light as the measurement says, drawn stronger so that the eye can see it.
  const flux = { value: 1 }, width = { value: 1 };
  const star = new T.Mesh(keep(new T.PlaneGeometry(2, 2)), keep(new T.ShaderMaterial({ ...look, uniforms: { flux, light, width }, name: 'The star that Gaia looks at',
    vertexShader: `uniform float width; varying vec2 vAt; void main() { vAt = position.xy; vec4 view = modelViewMatrix * vec4(0., 0., 0., 1.); view.xy += position.xy * width; gl_Position = projectionMatrix * view; }`,
    fragmentShader: `uniform float flux, light; varying vec2 vAt;
      void main() {
        float r = length(vAt), edge = 1. - smoothstep(.55, 1., r), disc = 1. - smoothstep(.105, .135, r);
        vec3 c = vec3(1., .95, .86) * disc * 1.25 + vec3(1., .82, .58) * (exp(-r * r * 26.) * .75 + .055 / (1. + 40. * r * r)) * edge * flux;
        // A bright picture hides a loss of light, so a fainter star is also a little redder.
        gl_FragColor = vec4(c * flux * light * mix(vec3(1., .74, .46), vec3(1.), flux), 1.);
      }` })));
  const root = new T.Group(); root.name = 'Looks of Gaia at one star'; root.add(star, ray, thread, points);
  for (const part of root.children) { part.frustumCulled = false; part.renderOrder = 60; }
  const lost = i => i < values.length ? values[i] / deep : 0, eye = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3();
  return { root, star, looks: n, event,
    /** made: how far each look has come. day: the share of each step of the dark day. ray: strength of the light on its way to `gaia`, a place seen from the star.
     * from: the place of the camera, seen from the star as well. gap, drop: between two looks, and for all the light, in space. dot: the size of a dot in pixels. Returns the place of the deepest dot. */
    update({ made, day, ray: shine }, { gap, drop, dot, shown, wide, from, gaia }) {
      let x = 0; const low = before + event[1] - event[0], done = i => made[i + made.length - n] ?? 1;
      eye.copy(from); light.value = shown; size.value = dot; width.value = wide;
      for (let i = n - 1; i >= 0; i--) {
        const m = done(i); x -= gap * m;
        place[3 * i] = x; place[3 * i + 1] = values[i] * drop * m; shade[2 * i] = Math.min(1, m * 4); shade[2 * i + 1] = 1 - m;
      }
      dots.attributes.position.needsUpdate = dots.attributes.shade.needsUpdate = true;
      for (let i = 0; i + 1 < n; i++) thread.userData.lay(i, p.fromArray(place, 3 * i), q.fromArray(place, 3 * i + 3), eye, wide * .028, shade[2 * i] * done(i + 1), shade[2 * i + 2] * done(i + 1));
      ray.visible = shine > .004;
      if (ray.visible) ray.userData.lay(0, p.set(0, 0, 0), gaia, eye, wide * .05, .62 * shine, .22 * shine);
      const first = lost(before) * (event[0] < event[1] ? 1 : 0), dim = first * day[0] + (1 - first) * day[1] + (event[2] > event[1] ? (lost(n - 1) - 1) * day[2] : 0);
      flux.value = 1 - .74 * dim;
      return p.fromArray(place, 3 * low);
    },
    dispose() { for (const part of own) part.dispose(); } };
}
