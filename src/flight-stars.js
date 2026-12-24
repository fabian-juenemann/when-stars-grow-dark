// The points that lead from one place of the Story to the next: the one that is left stays bright while it shrinks, the one ahead stands out
// among all the others and grows all the way, so that everybody sees where the flight goes. They mark real places and are drawn brighter than these are.
import * as T from 'three';

export function createFlightStars() {
  // A square instead of a point: some graphics chips draw no large points, and a point vanishes as soon as its middle has left the picture.
  const square = new T.PlaneGeometry(2, 2);
  const root = new T.Group(); root.name = 'Stars of the flight'; root.visible = false;
  // Night falls over the map, and only over the map, where the flight begins and ends. So a star goes over into its own scene without a cut.
  const wide = new T.BufferGeometry();
  wide.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const night = new T.Mesh(wide, new T.ShaderMaterial({ name: 'Night over the map', transparent: true, depthWrite: false, depthTest: false, uniforms: { dark: { value: 0 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform float dark; void main() { gl_FragColor = vec4(0., 0., 0., dark); }' }));
  night.frustumCulled = false; night.renderOrder = 10010; root.add(night); // above every star of the map
  const stars = [0, 1].map(() => {
    const star = new T.Mesh(square, new T.ShaderMaterial({ name: 'Star of the flight', transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
      uniforms: { size: { value: new T.Vector2() }, light: { value: 0 }, middle: { value: 0 }, colour: { value: new T.Color(1, 1, 1) } },
      vertexShader: `
        uniform vec2 size; uniform float middle; varying vec2 at;
        void main() {
          vec4 view = modelViewMatrix * vec4(0., 0., 0., 1.), place = middle > .5 ? vec4(0., 0., 0., 1.) : projectionMatrix * view;
          at = position.xy;
          gl_Position = middle < .5 && view.z >= 0. ? vec4(2., 2., 2., 1.) : vec4(place.xy / place.w + position.xy * size, 0., 1.);
        }`,
      // A white disc in its own colour, with the soft light that the stars of the film have.
      fragmentShader: `
        uniform vec3 colour; uniform float light; varying vec2 at;
        void main() {
          float r = length(at), disc = 1. - smoothstep(.105, .135, r), rim = max(0., 1. - r);
          gl_FragColor = vec4((mix(colour, vec3(1.), .55) * disc + colour * (.95 * exp(-9. * r) + .10 * rim) * rim) * light, 1.);
        }` }));
    star.frustumCulled = false; star.renderOrder = 10011;
    root.add(star);
    return star;
  });
  return {
    root,
    /** How dark the map behind the two stars is, 0 to 1. */
    dim(dark) { night.visible = dark > .002; night.material.uniforms.dark.value = dark; },
    /** which: 0 the one that is left, 1 the one ahead. place: where it stands, null for the middle of the picture. disc: its width and height as shares of the picture. light: 0 to 1. */
    set(which, place, colour, disc, light) {
      const star = stars[which], { uniforms } = star.material;
      star.visible = light > .002;
      uniforms.middle.value = place ? 0 : 1;
      if (place) star.position.set(place.x, place.y, place.z);
      uniforms.colour.value.setRGB(...colour); uniforms.size.value.set(disc[0] * 8, disc[1] * 8); uniforms.light.value = light;
    },
    dispose() { square.dispose(); wide.dispose(); night.material.dispose(); for (const star of stars) star.material.dispose(); }
  };
}
