// How many pictures a view needs. Someone who flies needs all of them. Someone who reads or listens does not, and a
// view that nobody has touched for a while may stand still.

/** Milliseconds without a touch until a view slows down and until it stands still. */
export const CALM = Object.freeze({ slow: 10000, still: 45000, savingStill: 12000 });

/**
 * 'full': every refresh of the display. 'half': 30 pictures a second. 'still': the last picture stays.
 * acted, read: milliseconds since the visitor did something with the view, and since the pointer or a page last moved.
 * busy: a flight, a load or a fade. alive: a voice or a tone that belongs to the picture.
 * playing: the film runs. gentle: it moves slowly here. swift: a flight in the film or in Explore. The whole picture moves then, and 30 pictures a second would jerk.
 */
export function pace({ acted, read = acted, busy = false, alive = false, playing = false, gentle = false, swift = false, saving = false }) {
  if (playing) return gentle || saving && !swift ? 'half' : 'full';
  if (busy || swift) return saving && !swift ? 'half' : 'full';
  if (!alive && Math.min(acted, read) >= (saving ? CALM.savingStill : CALM.still)) return 'still';
  return saving || acted >= CALM.slow ? 'half' : 'full';
}

/**
 * Remembers when the view was last touched. A press, a key and a wheel over the picture count as acting on it. A pointer
 * that only moves and a page that scrolls count as reading: they keep the picture alive, but do not speed it up.
 */
export function createCalm({ windowRef = window, canvas, now = () => performance.now(), onWake = () => {} }) {
  let acted = now(), read = acted, x = NaN, y = NaN, still = false;
  function touch(acting) {
    read = now();
    if (acting) acted = read;
    if (!still) return;
    still = false;
    onWake();
  }
  function input(event) {
    const { type } = event;
    if (type === 'pointermove') {
      // Some browsers send a move without a movement when the page below the pointer changes.
      if (event.clientX === x && event.clientY === y) return;
      x = event.clientX; y = event.clientY;
      touch(!!event.buttons);
    } else touch(type !== 'focus' && type !== 'resize' && (type !== 'wheel' || event.target === canvas));
  }
  const types = ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'click', 'resize', 'focus'];
  const options = { passive: true, capture: true };
  for (const type of types) windowRef.addEventListener(type, input, options);
  return {
    /** The visitor or the app begins something: full speed from now on. */
    touch: () => touch(true),
    /** When that was the last time. */
    get acted() { return acted; },
    read(state) {
      const time = now(), level = pace({ ...state, acted: time - acted, read: time - read });
      still = level === 'still';
      return level;
    },
    dispose() { for (const type of types) windowRef.removeEventListener(type, input, options); }
  };
}

// Cards of their own that draw this universe at 60 pictures a second. The graphics inside a processor shares its memory and its heat with
// the processor, also where its name sounds the same: 'Radeon Graphics', 'Radeon 780M', 'Radeon RX Vega 10 Graphics', 'Arc B390'.
const OWN_CARD = [
  /\b(?:RTX|TITAN)\b/i, /\bGTX\s*(?:9[5-9]\d|1[06]\d\d)/i,
  /\bRadeon(?:\(TM\))?\s*(?:RX\s*(?:[5-9]\d{3}|[45][5-9]0|Vega\s*(?:56|64))|Pro\s*(?:W[5-9]\d{3}|5[3-7]00|Vega)|VII)/i,
  /\bArc(?:\(TM\))?\s*(?:Pro\s*)?(?:A[357]|B[567])\d0/i, /\bApple M\d+ (?:Pro|Max|Ultra)\b/i
];
/** Is this the name of a strong graphics card? A browser that hides or blurs the name gives no answer, and that counts as no. */
export const strongCard = name => typeof name === 'string' && OWN_CARD.some(card => card.test(name));

/** The name of the graphics card that draws the page, as far as the browser tells it. */
export function cardName(gl) {
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  } catch { return ''; }
}

/**
 * Do the flights of a page that saves energy come out evenly with all pictures? Measured while they run, on every device. A device that
 * is late too often keeps the steady 30 pictures for the rest of the visit, because an uneven flight looks worse than a slower one.
 * skip: pictures at the start of a flight that do not count, the graphics card is still speeding up. every: pictures to a verdict.
 */
export function createFlightCheck({ late = 22, skip = 20, every = 60, share = .2 } = {}) {
  let even = true, seen = 0, slow = 0;
  return {
    get even() { return even; },
    fail() { even = false; },
    /** flying: this picture belongs to such a flight. ms: the time since the picture before it, 0 if unknown. */
    read(flying, ms) {
      if (!flying) { seen = slow = 0; return; }
      if (!(ms > 0) || ms > 120 || ++seen <= skip) return;
      if (ms > late) slow++;
      if (seen < skip + every) return;
      if (slow > every * share) even = false;
      seen = skip; slow = 0;
    }
  };
}

const SAVING = 'gaia_doku_save_energy_v1';
/**
 * 'Save energy': fewer pictures a second, fewer lines in motion and an earlier rest. The page chooses it by the graphics card. Whoever
 * uses the switch decides for this browser from then on.
 * button: carries the state in aria-pressed. apply: tells the picture. suggested: the choice of the page.
 */
export function bindSaving(button, apply, storage, suggested = false) {
  const set = on => {
    button.setAttribute('aria-pressed', String(on));
    button.lastElementChild.textContent = on ? 'On' : 'Off';
    apply(on);
  };
  let chosen = null;
  try { chosen = storage?.getItem(SAVING) ?? null; } catch {}
  set(chosen === null ? suggested : chosen === '1');
  button.addEventListener('click', () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    set(on);
    try { storage?.setItem(SAVING, on ? '1' : '0'); } catch {}
  });
}

/** The share of the lines that a view keeps while it flies. The eye does not follow fine detail in motion. */
export const FLIGHT_LINES = .85;

/** The share of its lines that the dust of the Milky Way has in motion, and half of them where the page saves energy. Dust is soft, and the stars in front of it keep every line. */
export const dustShare = (moving, saving = false) => saving ? .5 : moving ? .84 : 1;
/**
 * Draws fewer lines while the view moves, and all of them again as soon as it comes to rest.
 * wait: how long a movement or a rest has to last, so that a short turn changes nothing.
 */
export function createFlightDetail(stage, { lines = FLIGHT_LINES, wait = .25, rest = .3 } = {}) {
  let full = null, moved = 0, stood = 0;
  return {
    get soft() { return full !== null; },
    /** The scale that comes back after the flight, or null at rest. */
    get full() { return full; },
    /** As many lines as this view may have now. */
    get lines() { return full === null ? Infinity : lines; },
    /** All lines at once, for a picture that is saved. */
    whole() {
      if (full === null) return;
      const scale = Math.max(full, stage.budget.scale);
      full = null;
      moved = stood = 0;
      stage.quality(scale, stage.adaptive);
    },
    /** Call before a picture is drawn. flying: a flight of the app, which is soft from its first picture on. */
    update(moving, sec, flying = false) {
      const { budget } = stage;
      moved = moving ? moved + sec : 0;
      stood = moving ? 0 : stood + sec;
      if (full === null) {
        if (!(flying || moved >= wait) || !(budget?.scale > lines)) return;
        full = budget.scale;
      } else if (stood >= rest) return this.whole();
      if (budget.scale > lines) stage.quality(lines, stage.adaptive);
      // The budget may still go lower under load, but not back up in the middle of a flight.
      budget.ceiling = Math.min(budget.ceiling, lines);
    }
  };
}

/**
 * The parts of a film in which the picture moves so slowly that 30 pictures a second are enough.
 * speed(t): how fast it moves at t, 1 is the limit. A part begins and ends clear of any fast movement and is long enough
 * that the change is worth it.
 */
export function gentleParts(speed, end, { step = .1, clear = .5, least = 4 } = {}) {
  const parts = [];
  let from = null;
  const close = to => {
    if (from !== null && to - from - 2 * clear >= least) parts.push([from + clear, to - clear]);
    from = null;
  };
  for (let i = 0; i * step <= end; i++) {
    const t = i * step;
    if (speed(t) > 1) close(t);
    else from ??= t;
  }
  close(end);
  return parts;
}
export const within = (parts, t) => parts.some(([from, to]) => t >= from && t < to);
