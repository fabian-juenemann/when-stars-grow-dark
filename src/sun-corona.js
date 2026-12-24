// The Sun's corona and prominences as photographed during the total eclipse of 8 April 2024, made by scripts/pack-corona.mjs.
// The photograph gives the pattern. The fall-off with distance follows Baumbach (1937).
import * as T from 'three';
import { optionalAsset, twice } from './optional-asset.js';
import { sunMapState } from './sun-maps.js';
import { FROM, drawn } from './proof-sources.js';

// Distances in solar radii. Light against the mean of each ring is stored in octaves, 128 stands for the mean.
export const CORONA = { width: 4096, height: 512, inner: 1.065, outer: 4.4, octaves: 1.25 };
// Red light of hydrogen above the corona, against the mean corona at that distance. The tint is measured in the photograph.
export const PROMINENCES = { width: 2048, height: 48, inner: 1.065, outer: 1.2, scale: 1.5, tint: [1, 0.37, 0.57] };

const flat = value => { const map = new T.DataTexture(new Uint8Array([value]), 1, 1, T.RedFormat); map.needsUpdate = true; return map; };

const smooth = { corona: flat(128), prominences: flat(0) };
export const sunCorona = {
  uCoronaMap: { value: smooth.corona },
  uProminences: { value: smooth.prominences },
  uCoronaMaps: { value: 0 }
};

let load = null, lean = false, root = '', changed = null;
let covered = true, fromPole = false, told = 'loading';
// The photograph looks at the equator of the Sun. Its pattern fades towards the poles, where no such picture
// exists. These are the sines of the angle between the pole and the line of sight. The shader, the text and the credit
// share the first one: at or below it nothing of the photograph is left.
const POLE = [0.13, 0.5];

const maps = optionalAsset({
  request: twice(signal => {
    // Async, so that a loader that throws at once gets its second attempt as well.
    const get = async (name, { width, height }) =>
      load(root + name + '.webp', false, lean ? width / 2 : width, { height: lean ? height / 2 : height, globe: true, redOnly: true, anisotropy: 4, signal });
    return Promise.all([get('corona-4k', CORONA), get('prominences-2k', PROMINENCES)]);
  }),
  use([corona, prominences]) {
    sunCorona.uCoronaMap.value = corona;
    sunCorona.uProminences.value = prominences;
    sunCorona.uCoronaMaps.value = 1;
    told = sunCoronaSource();
    changed?.();
  }
});

/** State of the photograph: 'ready', 'loading', 'failed' or, past the time limit, 'stalled'. */
export const sunCoronaState = () => sunCorona.uCoronaMaps.value ? 'ready' : maps.state;

/**
 * What the Sun wears with this filter, for every label. Besides the states of its images, the Corona view knows
 * 'pole', where no photograph exists, and a disc that is not covered from here: 'open', or 'plain' without images.
 */
export function sunImageState(filter) {
  if (filter !== 'coronagraph') return sunMapState();
  if (!covered) return sunMapState() === 'ready' ? 'open' : 'plain';
  const state = sunCoronaState();
  return state === 'ready' && fromPole ? 'pole' : state;
}

/**
 * The same for the texts about the corona: the 'photo', the smooth model because the photograph is 'loading' or
 * 'missing' or because the camera is above a 'pole', or the 'open' disc when the Sun is too close or too far to cover it.
 */
export function sunCoronaSource() {
  const state = sunImageState('coronagraph');
  return { ready: 'photo', failed: 'missing', stalled: 'missing', plain: 'open' }[state] ?? state;
}

function tell() {
  const source = sunCoronaSource();
  if (source === told) return;
  told = source;
  changed?.();
}

/** The engine lends its image bank. Without it, or before the maps arrive, the corona is smooth. */
export function setSunCoronaLoader(loader, options = {}) {
  load = loader;
  lean = !!options.lean;
  root = options.root ?? './assets/sun/';
  changed = options.changed ?? null;
  maps.forget();
  covered = true;
  fromPole = false;
  told = 'loading';
  sunCorona.uCoronaMap.value = smooth.corona;
  sunCorona.uProminences.value = smooth.prominences;
  sunCorona.uCoronaMaps.value = 0;
}

/** The Sun reports each frame whether its disc is covered and the sine of the angle between its pole and the eye. */
export function viewSunCorona(isCovered, side) {
  covered = isCovered;
  fromPole = side <= POLE[0];
  tell();
}

/** Any drawn Sun with a covered disc requests the maps once. Until they arrive, the smooth corona stays in place. */
export function wantSunCorona() {
  if (load) maps.want();
}

/** A visit to the Sun gives up a failed or silent request, so that the next frame with a covered disc asks again. */
export function renewSunCorona() {
  if (maps.state === 'failed' || maps.state === 'stalled') maps.forget();
}

/** Request the maps for a visitor who chose the filter. After a failure or a long silence this starts anew. */
export async function ensureSunCorona() {
  if (!load) return false;
  const work = maps.ask();
  tell();
  const got = await work;
  tell();
  return !!got;
}

/** The look of the Sun on screen. Where its disc cannot be covered, the Corona view shows the open disc. */
export const sunView = filter => filter === 'coronagraph' && sunCoronaSource() === 'open' ? 'true' : filter;

/** 'photo' or 'map' while a stand-in is on screen in this view of the Sun, otherwise nothing. */
export const sunMissing = filter => sunView(filter) !== 'coronagraph' ? sunMapState() === 'ready' ? '' : 'map' : sunCoronaSource() === 'photo' ? '' : 'photo';

/** Mean brightness of the corona in millionths of the middle of the solar disc, Baumbach (1937). */
export function coronaBrightness(r) {
  return 0.0532 * r ** -2.5 + 1.425 * r ** -7 + 2.565 * r ** -17;
}

const f = v => v.toFixed(5);
export const SUN_CORONA_GLSL = /* glsl */ `
uniform sampler2D uCoronaMap;
uniform sampler2D uProminences;
uniform float uCoronaMaps;
uniform float uSunCorona;

// Corona of the Sun around the hidden disc. p is the point of the line of sight closest to the centre, in solar radii.
vec3 sunCorona(vec3 p, vec3 toEye) {
  float r = max(length(p), 1.0);
  vec3 north = vec3(0.0, 1.0, 0.0) - toEye * toEye.y;
  float side = length(north);
  north /= max(side, 1e-4);
  // Straight above a pole there is no direction around the Sun. The pattern has faded there, any angle will do.
  vec2 turn = vec2(dot(p, north), dot(p, cross(toEye, north)));
  if (dot(turn, turn) < 1e-12) turn = vec2(1.0, 0.0);
  vec2 at = vec2(atan(turn.y, turn.x) * 0.15915494, 1.0 - log(r / ${f(CORONA.inner)}) * ${f(1 / Math.log(CORONA.outer / CORONA.inner))});
  vec2 dx = dFdx(at), dy = dFdy(at);
  dx.x -= floor(dx.x + 0.5);
  dy.x -= floor(dy.x + 0.5);
  // The brightness drops a thousandfold within the picture. The display compresses it, like a long exposure on film.
  float light = pow((0.0532 * pow(r, -2.5) + 1.425 * pow(r, -7.0) + 2.565 * pow(r, -17.0)) * ${f(1 / coronaBrightness(1.055))}, 0.5) * 1.2;
  // The pattern fades beyond the photograph and when the camera looks down on a pole, where no such picture exists.
  float known = uCoronaMaps * (1.0 - smoothstep(${f(CORONA.outer * 0.8)}, ${f(CORONA.outer)}, r)) * smoothstep(${f(POLE[0])}, ${f(POLE[1])}, side);
  float pattern = 1.0, gas = 0.0;
  if (known > 0.0) {
    pattern = exp2((textureGrad(uCoronaMap, at, dx, dy).r * 2.0 - 1.00392) * ${f(CORONA.octaves)} * known);
    float rise = ${f(1 / (PROMINENCES.outer - PROMINENCES.inner))}, row = 1.0 - (r - ${f(PROMINENCES.inner)}) * rise;
    vec2 scale = vec2(1.0, r * rise * ${f(Math.log(CORONA.outer / CORONA.inner))});
    if (row > 0.0) gas = textureGrad(uProminences, vec2(at.x, min(row, 1.0)), dx * scale, dy * scale).r * ${f(PROMINENCES.scale)} * known;
  }
  // The eye loses the outer corona in the brightness of the sky. Here it fades into the dark.
  float field = 1.0 - smoothstep(2.0, 6.2, r);
  // The corona next to the disc is shown almost white. A shorter exposure keeps the colour of the prominences.
  vec3 white = uColorInner * light * pattern;
  return mix(white, vec3(${PROMINENCES.tint.map(f).join(', ')}) * (0.34 + 0.4 * gas), smoothstep(0.0, 0.5, gas)) * field;
}
`;

// How the parts around the disc are known. The disc itself has a map and speaks through its caption.
// A stage that lends its star to others gives their words with instead.
export function proveSun({ root, body, corona, loops, glint }, filter, instead = () => null) {
  const photo = drawn('the corona', FROM.eclipse, { note: 'One photograph from Earth gives the corona its pattern and turns towards every view.' });
  const prove = (part, words, other = () => null) => { const own = drawn(words); part.userData.proof = () => instead() ?? other() ?? own; };
  prove(corona, 'the corona', () => sunView(filter()) === 'coronagraph' && sunCoronaSource() === 'photo' ? photo : null);
  prove(loops, 'the arches of gas');
  for (const part of root.children) if (part !== body) prove(part, part === glint ? 'the glare of the Sun' : 'the disc that covers the Sun');
}
