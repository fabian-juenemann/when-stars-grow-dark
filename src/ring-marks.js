// A mark is a star with a ring around it, drawn as one point. In a mark of less than seven pixels the ring is thinner than a pixel.
// Read once per pixel, it flickers in motion. Drawn narrower, as steadyPoints does with a star, it would shrink and jump back at rest.
// So the star is read at four places of the pixel and drawn narrower by the width they add. The ring keeps its radius. It is read once
// and gets the width of a pixel by calculation, as the mean of the frames gives it in a still image.

/** For the vertex shader: the size in pixels of a mark that needs this, 0 for all others. core is the width of the star without its ring. */
export const MARK_SIZE = `
      float smallMark(bool ringed, float size, float core) {
        return ringed && uSettling < 0.5 && size * core < 1.2 ? size : 0.0;
      }`;

/**
 * For the fragment shader: the light of a small mark at q, which is colour times alpha of one reading. ring is its radius, its sharpness
 * and its strength. part is how much of it there is at this place, and on average around the circle: a dash of a small ring is thinner
 * than a pixel and would flicker. The shader has body(r), the strength of the star without its ring, and vAlpha.
 */
export const MARK_LIGHT = `
      float bodyLight(float r) {
        float strength = r > 1.0 ? 0.0 : body(r);
        return strength * clamp(strength * vAlpha, 0.0, 1.0);
      }
      vec4 smallMark(vec2 q, float size, float core, vec3 ring, vec2 part) {
        float sigma = 0.5 * core * size;
        float quiet = clamp((0.6 - sigma) * 10.0, 0.0, 1.0);
        float narrow = sigma / max(0.3, sqrt(max(0.0, sigma * sigma - 0.0625 * quiet * quiet)));
        float apart = 0.5 * quiet / size;
        float light = 0.25 * narrow * narrow * (
          bodyLight(narrow * length(q + vec2(-apart, -apart))) + bodyLight(narrow * length(q + vec2(apart, -apart))) +
          bodyLight(narrow * length(q + vec2(-apart, apart))) + bodyLight(narrow * length(q + vec2(apart, apart))));
        // The ring adds alpha * (2 * body * ring + ring * ring). Both are Gaussians across it, and a pixel makes them wider and lower.
        // What a pixel at r sees of the ring lies nearer to it than r, so the star behind it is read there.
        float r = length(q);
        float soft = quiet * ring.y / size;
        soft *= soft / 1.5;
        float off = (r - ring.x) * ring.y;
        float under = body(ring.x + (r - ring.x) / (1.0 + soft));
        light += mix(part.x, part.y, quiet) * vAlpha * ring.z * (2.0 * under * exp(-off * off / (1.0 + soft)) / sqrt(1.0 + soft)
          + ring.z * exp(-2.0 * off * off / (1.0 + 2.0 * soft)) / sqrt(1.0 + 2.0 * soft));
        float a = min(1.0, sqrt(light * vAlpha));
        return a > 0.0 ? vec4(vColor * (light / a), a) : vec4(0.0);
      }`;
