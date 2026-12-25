// Every find of the study has a story that is spoken. This is the walk through them, one star after the other, so that nobody has to
// choose from a long list of names.

import { WALK } from './star-walk.js';

const KEPT = 'gaia_doku_stories_v1';
const key = star => String(star.source_id || star.id), rank = star => star.showcase_index ?? 1e6;

/**
 * The stars that tell their story, in the order of the walk: neighbours differ in cause, picture and colour. What the Story does not show
 * comes first and the stars of the film last, because whoever has seen the film knows them. A find that the plan does not name comes before them.
 */
export function storyOrder(stars, hasVoice, film = [], plan = WALK) {
  const last = film.map(String), place = star => last.includes(key(star)) ? 2e6 + plan.indexOf(star.showcase_index) : plan.includes(star.showcase_index) ? plan.indexOf(star.showcase_index) : 1e6 + rank(star);
  return stars.filter(star => star.plain_en && star.isShowcase && hasVoice(star)).sort((a, b) => place(a) - place(b));
}

/** Remembers how far the visitor has come on the walk. A star whose story was heard to its end counts as done. */
export function createStoryMark(list, storage) {
  let at = 0;
  try { at = Math.max(0, list.findIndex(star => key(star) === storage?.getItem(KEPT))); } catch {}
  function put(i) {
    at = i;
    try { if (i) storage?.setItem(KEPT, key(list[i])); else storage?.removeItem(KEPT); } catch {}
  }
  const of = id => list.findIndex(star => star.id === id);
  return {
    /** The star at which the walk begins or goes on. */
    get star() { return list[at] ?? null; },
    /** False until the visitor has come past the first star. */
    get begun() { return at > 0; },
    get note() { return at ? `Go on at ${at + 1} of ${list.length}` : `${list.length} to hear`; },
    reached(id) { const i = of(id); if (i >= 0) put(i); },
    told(id) { const i = of(id); if (i >= 0) put((i + 1) % list.length); }
  };
}

/**
 * Plays one star after the other. next() goes on. touched(): milliseconds since the visitor did something, because nobody may be pulled
 * away from a star that they are just turning.
 */
export function createPlayAll({ next, touched, pause = 2500, calm = 4000, onChange = () => {} }) {
  let on = false, timer = null;
  const stop = () => { clearTimeout(timer); timer = null; };
  function go() {
    timer = null;
    const left = calm - touched();
    if (left > 0) { timer = setTimeout(go, Math.max(250, left)); return; }
    next();
  }
  return {
    get on() { return on; },
    set(value) { if (on === !!value) return; on = !!value; stop(); onChange(on); },
    /** The story of the present star has ended. */
    told() { if (on && !timer) timer = setTimeout(go, pause); },
    /** Another star is on the screen, or none. */
    stop
  };
}
