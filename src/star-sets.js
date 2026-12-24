// Which stars are on screen at the Milky Way: all checked stars of this study, or only those that were looked at closely.
// Behind them the computed galaxy stays as a dimmed map without points of its own. It keeps its full light until the real
// stars are here, and when their file fails. The film alone also shows luminous stars of Gaia from a small file.
// A star has a place on the map only if its distance is measured. The other checked stars of the study are drawn at
// their measured direction, on the sky of the Sun, and leave the screen when the camera leaves the Sun.
import * as T from 'three';
import { GALAXY_RADIUS_LY } from './config.js';
import { MARK, readGaiaStars, readStudyStars } from './gaia-stars.js';
import { starTint } from './star-colours.js';
import { GAIA } from './picture-caption.js';
import { pointInFrame } from './picture-sight.js';
import { checkedProof, directionProof, gaiaProof } from './proof-cosmic.js';
import { attempt } from './optional-asset.js';
import { smooth } from '/saltkit/engine/math.js';
import { evenPoints } from '/saltkit/engine/steady-marks.js';

export const FILES = { gaia: 'data/gaia-luminous.bin', study: 'data/study-stars.bin' };
/** How long a download may take. The start waits for the small file of the study. */
const LIMIT = { gaia: 60000, study: 30000 };
/** The sky of the Sun is right only near the Sun. It fades between 50 and 600 light years, in units of the map. */
export const NEAR_SUN = [.001, .012];

const vertex = `
  attribute vec4 aLight; // colour of the star, then its luminosity, or for stars of the study its brightness
  uniform vec3 uEye;     // camera seen from the Sun, subtracted in double precision before it gets here
  uniform vec2 uRange;   // magnitude of the brightest and the faintest star of the file
  uniform float uH, uGain, uFade;
  varying vec3 vLight;
  varying float vSize, vWide;
  void main() {
    #ifdef SKY
      vec3 rel = position * 4.; // a direction seen from the Sun, wherever the camera is
    #else
      vec3 rel = position - uEye;
    #endif
    vec3 at = mat3(viewMatrix) * rel;
    if (uFade <= 0. || at.z >= -1e-6) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
    #ifdef STUDY
      // Seen from the Sun every star has the brightness that Gaia measured. Its light then follows the distance to the
      // camera. The range is pressed together: a star 100 times brighter gets about 4 times the light on the screen.
      float light = exp2(-1.3288 * (mix(uRange.x, uRange.y, aLight.a) - 13.));
      #ifndef SKY
        light *= dot(position, position) / max(dot(rel, rel), 1e-9);
      #endif
      float flux = min(uGain * pow(light, .3), 3.);
    #else
      // The light that a star of this luminosity sends over this distance. It keeps its true ratio to all the others.
      float flux = uGain * exp2(-1.3288 * (mix(uRange.x, uRange.y, aLight.a) + 5.)) / max(dot(rel, rel), 1e-7);
    #endif
    float scale = uH / 1080.;
    // No star shows a disc here. More light only makes its point spread reach further before it is lost in the dark.
    float reach = sqrt(max(0., log2(flux * 90. + 1.)));
    vSize = clamp(scale * (1.6 + 1.05 * reach + 2.1 * max(0., reach - 3.4)), 3., 34.);
    vWide = smoothstep(.35, 6., flux);
    vLight = aLight.rgb * min(flux, 60.) * uFade;
    gl_PointSize = vSize;
    gl_Position = projectionMatrix * vec4(at, 1.);
    vSize /= scale;
  }
`;
const fragment = `
  varying vec3 vLight;
  varying float vSize, vWide;
  void main() {
    vec2 q = gl_PointCoord * 2. - 1.;
    float r2 = dot(q, q);
    if (r2 >= 1.) discard;
    float p2 = r2 * vSize * vSize * .25, edge = (1. - r2) * (1. - r2);
    // A sharp core and, for the brightest, the faint wide skirt that every telescope adds. The core of a faint star reaches the rim of its
    // small sprite and fades there, because a cut edge would flicker from pixel to pixel while the view turns.
    float light = exp2(-1.55 * p2) * (1. - r2 * r2 * r2) + .035 * vWide / (1. + .55 * p2) * edge;
    gl_FragColor = vec4(vLight * light, 1.);
  }
`;

function cloud(name, defines = {}) {
  const material = new T.ShaderMaterial({ name, defines, vertexShader: vertex, fragmentShader: fragment,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uEye: { value: new T.Vector3() }, uRange: { value: new T.Vector2() }, uH: { value: 1080 }, uGain: { value: 1 }, uFade: { value: 0 } } });
  // The same light at every place between the pixels, also while the view turns. A still image smooths its points itself, and the engine then
  // leaves these alone. The width of the light as a part of the sprite, for the core with its faded rim: exact to 2 per cent.
  evenPoints(material, { light: 'vLight', core: 'vec4(1.0, pow(29.2 + .288 * vSize * vSize * vSize * vSize, -.25), 0.0, 0.0)' });
  const points = new T.Points(new T.BufferGeometry(), material);
  points.name = name;
  points.frustumCulled = false;
  points.visible = false;
  return points;
}
function fill(points, place, light) {
  points.geometry.setAttribute('position', new T.BufferAttribute(place, 3));
  points.geometry.setAttribute('aLight', new T.BufferAttribute(light, 4, true));
  points.geometry.boundingSphere = null; // The start drew this cloud once while it was empty, and three.js keeps the size it had then.
}

/** Beyond this distance from the centre the whole Milky Way is a small picture. The computed galaxy then stands for it in every choice. */
const FAR = 12;
/** One set after the other: the old one leaves the screen in the first half of the change, the new one comes in the second. */
const seen = part => smooth(.5, 1, part);
/** sun: place of the Sun on the map. changed: called when a set arrives or fails. onStudy: gets the checked stars as soon as their file
 * is read, before anybody is told. closing: signal that ends the downloads. reducedMotion: a value, or a function that is asked each time.
 */
export function createStarSets(scene, { sun, root, changed, onStudy, closing, lean = false, reducedMotion = false }) {
  const gaia = cloud('Gaia DR4 stars, the most luminous'), study = cloud('Checked stars of this study, measured distance', { STUDY: 1 });
  const sky = cloud('Checked stars of this study, direction only', { STUDY: 1, SKY: 1 });
  // Behind nothing and in front of the computed light, which would otherwise swallow part of the stars.
  gaia.renderOrder = 10005; study.renderOrder = sky.renderOrder = 10004;
  const words = new Map(); // how each set is known, with the number from its file
  // For the caption of a saved picture and for "How do we know?". The files hold places seen from the Sun, and the sky has no place of its own.
  for (const p of [gaia, study, sky]) {
    p.position.set(sun.x, sun.y, sun.z);
    p.userData.shows = camera => {
      const around = p === sky ? { geometry: p.geometry, matrixWorld: new T.Matrix4().setPosition(new T.Vector3().setFromMatrixPosition(camera.matrixWorld)) } : p;
      return pointInFrame(camera, around, { scale: p === sky ? 4 : 1 }) && { still: p !== sky, light: p.material.uniforms.uFade.value, data: GAIA, proof: words.get(p) };
    };
  }
  scene.add(gaia, study, sky);
  const share = { study: 0, closer: 0, galaxy: 1 };
  const status = { gaia: 'idle', study: 'idle' };
  const asked = {};
  let choice = 'study', count = 0, checked = null, last = 0, film = 0, inside = 0, ground = 0, far = false, all = false;
  const still = () => typeof reducedMotion === 'function' ? reducedMotion() : reducedMotion;
  // Both choices need the file of the study: it says where the stars are.
  const state = () => status.study;

  /** One request for each file, whoever asks: the start, the switch, the film. Resolves to whether the stars are here.
   * A file that failed is asked for again by the next visit. */
  function load(k) {
    return status[k] === 'ready' ? Promise.resolve(true) : asked[k] ??= fetchSet(k).finally(() => { delete asked[k]; });
  }
  async function fetchSet(k) {
    status[k] = 'loading'; changed?.();
    try {
      const buffer = await attempt(async signal => {
        const r = await fetch(root + FILES[k], { signal });
        if (!r.ok) throw Error('Stars unavailable');
        return r.arrayBuffer();
      }, { ms: LIMIT[k], closing });
      if (k === 'study') takeStudy(buffer);
      else {
        const s = readGaiaStars(buffer, starTint, { unitLy: GALAXY_RADIUS_LY, limit: lean ? 120000 : Infinity });
        fill(gaia, s.place, s.light);
        gaia.material.uniforms.uRange.value.set(s.brightest, s.faintest); count = s.count; words.set(gaia, gaiaProof(count));
      }
      status[k] = 'ready';
    } catch { status[k] = 'failed'; }
    if (!closing?.aborted) changed?.();
    return status[k] === 'ready';
  }

  /** One file serves both choices and the film. The stars to visit are drawn by the app. */
  function takeStudy(buffer) {
    const s = readStudyStars(buffer, starTint, { unitLy: GALAXY_RADIUS_LY });
    const some = (from, to) => {
      const keep = []; for (let i = from; i < to; i++) if (!(s.kind[i] & MARK.visit)) keep.push(i);
      const place = new Float32Array(3 * keep.length), light = new Uint8Array(4 * keep.length);
      keep.forEach((i, k) => { place.set(s.place.subarray(3 * i, 3 * i + 3), 3 * k); light.set(s.light.subarray(4 * i, 4 * i + 4), 4 * k); });
      return [place, light];
    };
    fill(study, ...some(0, s.placed)); fill(sky, ...some(s.placed, s.count));
    for (const p of [study, sky]) p.material.uniforms.uRange.value.set(...s.g);
    onStudy?.(s);
    checked = { count: s.count, placed: s.placed };
    words.set(study, checkedProof(s.placed)).set(sky, directionProof(s.count));
  }

  return {
    get choice() { return choice; },
    /** All checked stars, and how many of them have a measured distance. */
    get count() { return checked?.count ?? 0; }, get placed() { return checked?.placed ?? 0; },
    /** For the start and for each visit to a map of the stars: asks for the checked stars and resolves to whether they are here. */
    load,
    /** idle, loading, ready or failed. */
    get status() { return state(); },
    /** Which real stars are on screen in Explore: study, closer or none. Known with the decision, before the first of them is drawn. */
    get shown() { return aim(choice) ? choice : ''; },
    /** How much of the generated points of the computed galaxy may be on screen, 0 to 1. None beside real stars. */
    get computed() { return seen(share.galaxy); },
    /** How much light the computed galaxy keeps. Behind real stars it is a dimmed map. From the Sun the measured sky map takes its place. */
    model(backdrop) { return share.galaxy + backdrop * (share.study + share.closer) * (1 - inside); },
    /** May models show their generated points, those of the neighbour galaxies for example? Their light stays in every choice. */
    get points() { return share.galaxy > .5; },
    /** The stars that were looked at closely are marked in both choices. */
    get marked() { return share.study + share.closer; },
    /** 1 while they are the only stars on screen. They are larger then, so that the two choices look different from far away too. */
    get alone() { return share.closer / Math.max(share.study + share.closer, .001); },
    /** True as soon as the camera is too far from the Sun for a star without a distance. */
    get away() { return inside < .5; },
    get film() { return status.gaia === 'ready' ? film : 0; },
    /** For the labels of the film, counted in the files: Gaia stars on screen, checked stars, and how many of these have a place. */
    get drawn() { return { gaia: this.film > .02 ? count : 0, study: checked?.count ?? 0, placed: checked?.placed ?? 0 }; },
    /** True while a set fades. */
    get moving() { return Object.entries(share).some(([k, v]) => Math.abs(v - aim(k)) > .001); },
    choose(next) {
      if (next !== 'study' && next !== 'closer') throw Error('Unknown set of stars');
      choice = next;
      void load('study');
      changed?.();
    },
    /** For the film: fetch the file once and show the same stars there, 0 to 1. It never tries twice while the film runs. */
    prepare() { if (status.gaia === 'idle') void load('gaia'); },
    /** Decide first, then draw. Explore calls this before it works out the light of the galaxy and its neighbours, so that they and the
     * stars of one frame follow the same decision. A second call in the same frame changes nothing. every: the film shows all checked stars,
     * whatever Explore has chosen. jump: the film has come here in one step, so nothing fades. */
    decide(eye, now, every = false, jump = false) {
      all = every;
      const away = Math.hypot(eye.x - sun.x, eye.y - sun.y, eye.z - sun.z);
      inside = 1 - smooth(...NEAR_SUN, away);
      ground = 1 - smooth(Math.log(.003), Math.log(.16), Math.log(Math.max(away, 1e-6)));
      far = Math.hypot(eye.x, eye.y, eye.z) > FAR;
      const dt = Math.min(.1, Math.max(0, now - last)), cut = jump || still(); last = now;
      for (const k in share) {
        const to = aim(k);
        share[k] = cut ? to : dt && Math.abs(to - share[k]) < .004 ? to : share[k] + (to - share[k]) * (1 - Math.exp(-6 * dt));
      }
      return away;
    },
    /** allowed: Explore shows the chosen set. light: strength of the Gaia stars in the film, 0 everywhere else.
     * coming: how much of the chosen set the end of the film already shows, 0 to 1, so that nothing changes when Explore takes over. */
    update(eye, height, now, allowed = true, light = 0, coming = 0) {
      const away = this.decide(eye, now, all);
      film = allowed ? 0 : light;
      // In the film the galaxy keeps its full light and is seen from up to 196,000 light years. The exposure grows with the distance there, or the stars would be lost.
      const longer = allowed ? 1 : Math.min(4, Math.max(1, (away / 2.2) ** 2));
      // From outside the checked stars get more light, so that the whole cloud shows and not only the larger points in it.
      for (const [points, k, gain] of [[gaia, 'gaia', GAIN.gaia * exposure(away, inside) * longer], [study, 'study', GAIN.study * (1.7 - .7 * inside)], [sky, 'sky', GAIN.study]]) {
        const u = points.material.uniforms;
        const fade = k === 'gaia' ? film : (allowed ? 1 : coming) * seen(share.study) * (k === 'sky' ? inside : 1);
        points.visible = fade > .002 && !!points.geometry.attributes.position;
        u.uFade.value = fade; u.uGain.value = gain; u.uH.value = height;
        u.uEye.value.set(eye.x - sun.x, eye.y - sun.y, eye.z - sun.z);
      }
    },
    dispose() { for (const p of [gaia, study, sky]) { p.geometry.dispose(); p.material.dispose(); scene.remove(p); } }
  };
  // The computed galaxy stays until the real stars are there. A failed download leaves the screen as it was.
  function aim(k) {
    return k === (state() === 'ready' && !far ? all ? 'study' : choice : 'galaxy') ? 1 : 0;
  }
}
export const GAIN = { gaia: .24, study: .5 };
/** One exposure for the whole layer of Gaia stars, like the shutter of a camera. Far outside it is short enough for the arms of the
 * model to shine through, otherwise the cloud looks like a solid ball. Among the stars it is 8 times shorter. At the Sun it is 20 times
 * shorter, otherwise the stars cover the dark clouds of the Milky Way. The ratios between the stars stay true at every moment.
 * away: distance of the camera from the Sun in units of the map. inside: 1 at the Sun, 0 from the end of NEAR_SUN on. */
export const exposure = (away, inside = 1 - smooth(...NEAR_SUN, away)) => (away * away + .05) / (away * away + .4) * (1 - .6 * inside);
