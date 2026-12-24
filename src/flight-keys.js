// The four keys of the flight are a place on the keyboard, not four letters. Where an English or a German keyboard has W A S D, a French
// one has Z Q S D and a Dvorak one has , A O E. So the flight asks which key was pressed, and the pages show what is printed on it.

/** The keys of the flight by their place, named after the letters of an English keyboard. */
const PLACES = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyQ: 'q' };

/** 'w', 'a', 's', 'd' or 'q' for a key at that place, whatever is printed on it. Every other key keeps its own name. */
export function flightKey(event) {
  const { code, key } = event;
  if (Object.hasOwn(PLACES, code ?? '')) return PLACES[code];
  const name = key.toLowerCase();
  // The letter w of a French keyboard stands in the lowest row. Only a key that does not tell its place counts by its letter.
  return code && /^[wasdq]$/.test(name) ? '' : name;
}

const ENGLISH = { w: 'W', a: 'A', s: 'S', d: 'D', q: 'Q' }, FRENCH = { w: 'Z', a: 'Q', s: 'S', d: 'D', q: 'A' };
/** The best guess before anything is known. France and Belgium write on AZERTY, Canada and Switzerland do not. */
export function likelyLetters(language = '') {
  return { ...(/^(fr(-(?!CA|CH)\w+)?|nl-BE|br|oc|co)$/i.test(language) ? FRENCH : ENGLISH) };
}

/**
 * Knows what is printed on the keys of the flight. Chrome and Edge tell it. In other browsers the language is a first guess, and
 * every press on one of the keys corrects it.
 */
export function createKeyLetters({ nav = globalThis.navigator, target = globalThis.window } = {}) {
  const letters = likelyLetters(nav?.language), listeners = new Set();
  function learn(place, printed) {
    const letter = typeof printed === 'string' && [...printed].length === 1 && printed.trim() ? printed.toLocaleUpperCase() : null;
    if (!letter || letters[place] === letter) return;
    letters[place] = letter;
    for (const run of listeners) run();
  }
  async function ask() {
    try {
      const map = await nav?.keyboard?.getLayoutMap?.();
      if (map) for (const [code, place] of Object.entries(PLACES)) learn(place, map.get(code));
    } catch { /* A page inside another page may not ask. The guess stays. */ }
  }
  target?.addEventListener?.('keydown', event => {
    if (Object.hasOwn(PLACES, event.code ?? '') && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing) learn(PLACES[event.code], event.key);
  }, true);
  // Whoever switches the keyboard does it in another window.
  target?.addEventListener?.('focus', ask);
  const ready = ask();
  return {
    ready,
    /** 'W' for 'w' on an English keyboard, 'Z' on a French one. Several places in a row give several letters. */
    of: places => [...places].map(place => letters[place] ?? place).join(''),
    /** Fills a sentence: 'Hold {w} to fly' says 'Hold Z to fly' on a French keyboard. */
    fill(text) { return text.replace(/\{([wasdq]+)\}/g, (_, places) => this.of(places)); },
    /** Writes the letters into everything below root that carries data-keys. */
    label(root = document) { for (const node of root.querySelectorAll('[data-keys]')) node.textContent = this.of(node.dataset.keys); },
    onChange(run) { listeners.add(run); return () => listeners.delete(run); }
  };
}
let shared = null;
/** One for the whole page. */
export const keyLetters = () => shared ??= createKeyLetters();
