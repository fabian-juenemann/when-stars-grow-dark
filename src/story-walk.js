// "Star stories": the walk through all stars that tell their story. The button at the top left begins it or goes on where the visitor
// stopped. At a star, Prev and Next lead to its neighbours on the walk, and "Play all" goes on by itself after each story.
import { createPlayAll, createStoryMark } from './star-stories.js';
import { shortTitle } from './star-title.js';

function lastTouch() {
  let last = performance.now();
  const touched = event => { if (event.type !== 'pointermove' || event.buttons) last = performance.now(); };
  for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(type, touched, { capture: true, passive: true });
  return () => document.hidden ? 0 : performance.now() - last;
}

/** Seconds without a voice at a star that has not told its story. Its file may be missing, and "Play all" ends there. */
const SILENT = 15;

/**
 * stories: the stars in the order of the walk. visit(id, near): fly there, near from the star before. listen(id): start the voice.
 * touched(): milliseconds since the visitor did something, none in a tab that nobody sees. speaking(): a voice is heard or on its way.
 */
export function createStoryWalk({ stories, storage, visit, listen, touched = lastTouch(), speaking, sfx = () => {} }) {
  const $ = id => document.getElementById(id), bar = $('storyBar'), pill = $('storyWalk'), note = $('storyNote'), next = $('btnNextCase'), toggle = $('btnPlayAll');
  const places = new Map(stories.map((star, i) => [star.id, i])), mark = createStoryMark(stories, storage);
  let open = null, target = null, walking = false, silent = 0;
  const all = createPlayAll({ touched, onChange: sync, next() {
    const i = places.get(open);
    if (i === undefined || i === stories.length - 1) all.set(false);
    else go(i + 1);
  } });
  function sync() {
    note.textContent = mark.note;
    toggle.setAttribute('aria-pressed', String(all.on));
  }
  /** counts: the mark of the walk moves along. */
  function go(i, near = true, counts = true) {
    const star = stories[(i + stories.length) % stories.length];
    walking = counts; target = star.id;
    all.stop();
    visit(star.id, near);
  }
  /** The flight ended somewhere else, so the walk waits where it was. */
  function lost() { target = null; walking = false; all.set(false); }
  function start() { if (stories.length) go(places.get(mark.star.id), false); }
  pill.addEventListener('click', () => { sfx(); start(); });
  toggle.addEventListener('click', () => {
    sfx();
    all.set(!all.on);
    // The present star first. Its story may be over already, or the sound may be off.
    if (all.on) { walking = true; silent = 0; mark.reached(open); sync(); if (!speaking()) listen(open); }
  });
  bar.classList.toggle('no-stories', !stories.length);
  sync();
  return {
    start, has: id => places.has(id),
    /** Another star is open, or none. own: Prev and Next follow a search or a filter of the visitor. Returns what stands between them. */
    show(star, own = false) {
      const i = star ? places.get(star.id) : undefined, told = i !== undefined;
      open = star?.id ?? null; silent = 0;
      all.stop();
      // Whoever chooses a star by hand takes over from "Play all" and does not lose the place on the walk.
      if (star) { if (open !== target) { walking = false; all.set(false); } target = null; }
      // Between two stars of the walk none is open for a moment.
      if (!target && (!told || own)) all.set(false);
      if (told && walking) mark.reached(open);
      sync();
      toggle.hidden = !told || own;
      const after = told && !own ? stories[(i + 1) % stories.length] : null;
      next.classList.toggle('has-title', !!after);
      next.replaceChildren(after ? 'Next star' : 'Next', ...after ? [Object.assign(document.createElement('small'), { textContent: shortTitle(after.shortName) })] : []);
      return after ? `${i + 1} / ${stories.length}` : null;
    },
    /** One star on or back on the walk, or false where Prev and Next lead elsewhere. */
    step(by) { const i = places.get(open); if (i === undefined) return false; go(i + by, true, walking || !mark.begun); return true; },
    /** The story of this star was heard to its end. */
    told(id) { if (id !== open || !places.has(id)) return; silent = -Infinity; if (walking) { mark.told(id); sync(); } all.told(); },
    /** Every picture tells whether a flight is under way, and how many seconds it stands for. A flight that was stopped leaves nothing behind. */
    flight(on, sec) {
      if (target && !on) lost();
      if (!all.on || !open) return;
      silent = speaking() ? Math.min(silent, 0) : silent + Math.min(sec, .1);
      if (silent > SILENT) all.set(false);
    },
    /** Without a voice there is nothing to play. */
    mute() { all.set(false); },
    get playing() { return all.on; }
  };
}
