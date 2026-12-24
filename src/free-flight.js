// The free flight with quiet edges: the picture belongs to the sky. Drag turns, the wheel flies to where you look, a click travels to a
// thing, the line at the left leads from the observable universe down to Earth. The tools stand behind three words at the top. They press
// the buttons of the full bar, which stays in the page without being seen, so everything it can do is in one place.
import { createPlaces } from './free-places.js';

const $ = id => document.getElementById(id);
function element(tag, id, text) {
  const node = document.createElement(tag);
  if (id) node.id = id;
  if (text) node.textContent = text;
  return node;
}

/** The levels of the journey, from the outside in. */
export const STOPS = [['observable', 'The observable universe'], ['web', 'The cosmic web'], ['local_group', 'Neighbour galaxies'],
  ['galaxy', 'The Milky Way'], ['solar', 'The Solar System'], ['earth', 'Earth']];
/** Distance from the centre of the Milky Way, in units of the map, where one level ends and the next begins. */
const EDGES = [6, 65, 420], LEVELS = ['galaxy', 'local_group', 'web', 'observable'];
const LEVEL_OF = { M31: 'local_group', M33: 'local_group', local_group: 'local_group', web: 'web', cmb: 'observable', observable: 'observable' };

/** The level a stop belongs to, or null if the stop does not say. */
export function levelOf(key) {
  if (Object.hasOwn(LEVEL_OF, key)) return LEVEL_OF[key];
  if (key.startsWith('CL_')) return 'web';
  return /^(galaxy|nebula:|LMC$|SMC$|solar_sky$|sun_gal$)/.test(key) ? 'galaxy' : null;
}
/** The level at this distance. was: the level until now. It holds for 8 per cent beyond its edge, so that nothing flickers there. */
export function levelAt(distance, was) {
  const now = EDGES.filter(edge => distance > edge).length, before = LEVELS.indexOf(was);
  const near = before >= 0 && Math.abs(now - before) === 1 && Math.abs(distance / EDGES[Math.min(now, before)] - 1) < .08;
  return LEVELS[near ? before : now];
}

const ICONS = {
  find: '<circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l5 5"/>',
  photo: '<path d="M2.5 6h3.2l1.6-2.300h5.4L14.300 6h3.200v10.500h-15z"/><circle cx="10" cy="11" r="3.200"/>',
  full: '<path d="M7.500 3.500h-4v4M12.500 3.500h4v4M7.500 16.500h-4v-4M12.500 16.500h4v-4"/>',
  more: '<path d="M3 5.500h14M3 10h14M3 14.500h14"/>'
};
const LESSONS = {
  mouse: ['Hold the mouse button and drag to look around', 'Scroll forwards to fly where you are looking, scroll back to fly away'],
  touch: ['Drag with one finger to look around', 'Spread two fingers to fly forwards, pinch to fly back']
};
// At a star the same keys do something else, and nothing on the screen says so.
const AT_STAR = { mouse: [['W', 'S'], 'closer or further away', ['A', 'D'], 'around the star'], touch: ['Drag to turn, spread two fingers to come closer'] };

export function createFreeFlight({ engine, hud }) {
  const body = document.body, view = $('view'), has = name => body.classList.contains(name);
  const press = id => $(id)?.click(), isOn = id => $(id)?.getAttribute('aria-pressed') === 'true';
  const input = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse', lessons = LESSONS[input];
  const levels = $('qDepth'), hint = $('qHint'), tools = $('qTools'), menu = $('qMenu'), photo = $('qPhoto');
  let at = 'galaxy', step = 0;
  // Everything that listens beyond its own buttons stops with dispose().
  const life = new AbortController(), { signal } = life;

  // The line of levels.
  function tell() { levels.classList.add('told'); clearTimeout(tell.wait); tell.wait = setTimeout(() => levels.classList.remove('told'), 3500); }
  STOPS.forEach(([key, name], i) => {
    const button = element('button');
    button.type = 'button'; button.style.top = 100 * i / (STOPS.length - 1) + '%'; button.ariaLabel = name; button.dataset.key = key;
    button.append(element('span', '', name));
    button.addEventListener('click', event => { travel(key); tell(); if (event.detail) button.blur(); });
    levels.append(button);
  });
  const mark = () => { for (const button of levels.children) button.setAttribute('aria-current', button.dataset.key === at); };

  // On a journey the destination already counts, until the camera has come to rest.
  let aim = null, flown = false;
  function travel(key) {
    until = 0; flown = false; release();
    const to = levelOf(key);
    aim = to && { to, since: performance.now(), eye: '', still: 0 };
    if (to) { at = to; mark(); }
    if (key === 'giants') document.querySelector('#destGroups [data-stop="giants"]')?.click();
    else void engine.goFreeStop(key);
  }
  function level() {
    if (engine.freeDomain === 'solar') return engine.solarFocusKey === 'earth_solar' ? 'earth' : 'solar';
    if (engine.freeDomain !== 'cosmic') return 'earth';
    const now = performance.now(), place = engine.freePos?.toArray?.() ?? [0, 0, 0];
    if (aim) {
      const eye = place.map(v => v.toPrecision(4)).join();
      if (eye !== aim.eye) { aim.eye = eye; aim.still = now; }
      if (now - aim.since < 1200 || (now - aim.still < 700 && now - aim.since < 12000)) return aim.to;
      aim = null;
    }
    return levelAt(Math.hypot(...place), at);
  }

  // One lesson at a time. It leaves as soon as it has been done, or after seven seconds.
  function lesson() {
    hint.classList.add('gone');
    clearTimeout(lesson.wait);
    lesson.wait = setTimeout(() => {
      if (step >= lessons.length) { hint.textContent = ''; return; }
      const shown = step;
      hint.textContent = lessons[shown]; hint.classList.remove('gone');
      lesson.wait = setTimeout(() => learnt(shown), 7000);
    }, step ? 700 : 0);
  }
  function learnt(n) { if (n === step) { step++; lesson(); } }

  // The keys at a star, for a few seconds at the first two stars, or until both pairs have been used.
  let atStar = false, starsLeft = 2;
  const used = new Set();
  function starLesson() {
    clearTimeout(lesson.wait); clearTimeout(starLesson.wait);
    hint.classList.add('gone'); hint.classList.remove('star');
    if (!atStar) { if (free && step < lessons.length) lesson(); return; }
    if (starsLeft <= 0) return;
    // The flight to the star comes to rest first.
    starLesson.wait = setTimeout(() => {
      starsLeft--; hint.classList.add('star');
      hint.replaceChildren(...AT_STAR[input].flatMap(part => Array.isArray(part) ? part.map(key => element('kbd', '', key)) : [element('span', '', part)]).flatMap(node => [node, ' ']));
      hint.classList.remove('gone');
      starLesson.wait = setTimeout(() => hint.classList.add('gone'), 8000);
    }, 900);
  }
  addEventListener('keydown', event => {
    const pair = { w: 'depth', s: 'depth', arrowup: 'depth', arrowdown: 'depth', a: 'side', d: 'side', arrowleft: 'side', arrowright: 'side' }[event.key.toLowerCase()];
    if (!atStar || !pair) return;
    used.add(pair);
    if (used.size < 2 || starsLeft < 0) return;
    starsLeft = -1; clearTimeout(starLesson.wait);
    starLesson.wait = setTimeout(() => hint.classList.add('gone'), 1200);
  }, { signal });
  const places = createPlaces(engine, hud, { travel, wake });

  // The wheel holds a flight key for as long as it turns. At a planet or a chosen galaxy the app moves closer by itself.
  let held = null, until = 0, from = null;
  function release() { if (held) engine.keys[held] = 0; held = null; }
  // Whoever takes over with a key flies on with it, and the wheel lets go first.
  addEventListener('keydown', release, { capture: true, signal });
  // While the card after the film teaches, the wheel only does what the card asks for: fly closer or back, each in its own step.
  const lets = key => !hud.flightPractice || hud.flightPractice.acceptsPinch(key === 'f' ? .9 : 1.1);
  function hold() { if (!held) return; if (performance.now() > until || engine.mode !== 'free' || !lets(held)) release(); else requestAnimationFrame(hold); }
  addEventListener('wheel', event => {
    if (engine.mode !== 'free' || event.ctrlKey || (event.target !== view && !levels.contains(event.target))) return;
    learnt(1); wake(); aim = null;
    if (engine.solarFocusKey) {
      if (event.target !== view) view.dispatchEvent(new WheelEvent('wheel', { deltaY: event.deltaY, deltaMode: event.deltaMode, cancelable: true }));
      return;
    }
    event.preventDefault(); event.stopImmediatePropagation();
    if (!event.deltaY) return;
    const key = event.deltaY < 0 ? 'f' : 'b', now = performance.now(), fresh = !held;
    if (!lets(key)) return;
    if (fresh && engine.keys[key]) return;
    if (held && held !== key) engine.keys[held] = 0;
    held = key; flown = true; engine.keys[key] = 1;
    until = Math.min(now + 1400, Math.max(now, until) + Math.min(420, 90 + Math.abs(event.deltaY) * 2.6));
    if (fresh) hold();
  }, { capture: true, passive: false, signal });
  view.addEventListener('pointerdown', event => { from = [event.clientX, event.clientY]; if (!event.isPrimary) { learnt(1); aim = null; } }, { signal });
  addEventListener('pointermove', event => {
    if (!free) return;
    wake();
    if (from && event.buttons && Math.hypot(event.clientX - from[0], event.clientY - from[1]) > 60) learnt(0);
  }, { passive: true, signal });
  addEventListener('pointerup', () => { from = null; }, { signal });

  // Without a movement for a while the edges leave the picture.
  function wake() { body.classList.remove('q-idle'); clearTimeout(wake.wait); wake.wait = setTimeout(() => hud.flightPractice ? wake() : body.classList.add('q-idle'), 3500); }
  for (const name of ['pointerdown', 'keydown']) addEventListener(name, wake, { signal });

  // The three words at the top, and the list behind the last of them.
  function tool(id, icon, name, act) {
    const button = element('button', id);
    button.type = 'button';
    button.innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[icon]}</svg>`;
    button.append(element('span', '', name)); button.ariaLabel = name;
    button.addEventListener('click', event => { act(); if (event.detail) button.blur(); });
    return button;
  }
  function shut() { menu.hidden = true; body.classList.remove('q-menu'); more.setAttribute('aria-expanded', 'false'); }
  const state = on => on ? 'On' : 'Off';
  // for: the button of the full bar behind a line.
  const lines = () => [
    { name: 'Find a star of the study', for: 'btnExploreStars' },
    { name: 'Names in the picture', for: 'btnFreeLabels', state: state(isOn('btnFreeLabels')) },
    ...(engine.freeDomain === 'cosmic' ? [{ name: 'Measured galaxies only', for: 'btnFreeSurvey', state: state(isOn('btnFreeSurvey')) }] : []),
    { name: 'Sound', for: 'apMaster', state: state($('apMaster')?.checked) },
    // A star of the film speaks. Its words can stand below the picture.
    { name: 'Subtitles', for: 'btnCc', state: state(isOn('btnCc')) },
    { name: 'How to fly', act: () => { step = 0; starsLeft = 2; used.clear(); lesson(); } },
    { name: 'Watch the story', for: 'modeFilm' },
    { name: 'Open the star map', for: 'modeMap' },
    { name: 'Sources and credits', for: 'btnMethods' }
  ];
  function fill() {
    const focus = [...menu.children].indexOf(document.activeElement);
    menu.replaceChildren(...lines().map(line => {
      const button = element('button', '', line.name);
      button.type = 'button';
      if (line.for) button.dataset.for = line.for;
      if (line.state) button.append(element('b', '', line.state));
      // A switch stays in reach. Everything else leads somewhere, and the list closes.
      button.addEventListener('click', () => { if (line.act) line.act(); else press(line.for); if (line.state) setTimeout(fill, 60); else shut(); });
      return button;
    }));
    if (focus >= 0) menu.children[focus]?.focus();
  }
  const full = tool('qFull', 'full', 'Full screen', () => { shut(); press('btnFull'); });
  const more = tool('qMore', 'more', 'More', () => {
    if (!menu.hidden) return shut();
    fill(); menu.hidden = false; body.classList.add('q-menu'); more.setAttribute('aria-expanded', 'true');
  });
  more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', 'qMenu');
  tools.append(tool('qFind', 'find', 'All places', () => { shut(); press('chooseStop'); }),
    tool('qShoot', 'photo', 'Photo mode', () => { shut(); press('btnHideHud'); wake(); }), full, more);
  // The browser leaves the whole screen with Escape at any time. The way back stands here and not in the list.
  function sayFull() {
    const on = isOn('btnFull'), name = $('btnFull').getAttribute('aria-label') === 'Cinema view' ? 'Cinema view' : 'Full screen';
    full.ariaPressed = String(on); full.ariaLabel = name; full.title = (on ? 'Leave ' + name.toLowerCase() : name) + ' (F)';
  }
  const fullState = new MutationObserver(sayFull);
  fullState.observe($('btnFull'), { attributes: true, attributeFilter: ['aria-pressed', 'aria-label'] });
  signal.addEventListener('abort', () => fullState.disconnect(), { once: true });
  sayFull();
  addEventListener('pointerdown', event => { if (!menu.hidden && !menu.contains(event.target) && !tools.contains(event.target)) shut(); }, { capture: true, signal });
  addEventListener('keydown', event => {
    if (event.key !== 'Escape' || menu.hidden) return;
    event.preventDefault(); event.stopImmediatePropagation(); shut(); more.focus();
  }, { capture: true, signal });

  // A dialogue gives the focus back to its button in the full bar, which nobody can see. The word at the top takes it instead.
  let opener = null;
  tools.addEventListener('click', event => { opener = event.target.closest('button'); });
  menu.addEventListener('click', () => { opener = more; });
  document.addEventListener('close', () => setTimeout(() => {
    const now = document.activeElement;
    if (opener && has('q-free') && !document.querySelector('dialog[open]') && (!now || now === body || !now.getClientRects().length)) opener.focus({ preventScroll: true });
    opener = null;
  }), { capture: true, signal });

  // Photo mode: nothing but the picture. A click there only wakes the two buttons and never starts a journey.
  const save = element('button', 'qSave', 'Save picture'), done = element('button', 'qDone', 'Show controls');
  save.type = done.type = 'button';
  save.addEventListener('click', event => { void engine.captureScreenshot(); if (event.detail) save.blur(); });
  done.addEventListener('click', () => { press('btnShowHud'); wake(); });
  photo.append(save, done);
  let down = null;
  addEventListener('pointerdown', event => { down = [event.clientX, event.clientY]; }, { capture: true, signal });
  addEventListener('pointerup', event => {
    if (!has('hud-hidden') || !has('q-free') || event.target !== view || !down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) >= 6) return;
    event.stopImmediatePropagation();
    view.dispatchEvent(new PointerEvent('pointercancel', { pointerId: event.pointerId, pointerType: event.pointerType, clientX: event.clientX, clientY: event.clientY, bubbles: true }));
    from = null;
  }, { capture: true, signal });

  // The way back from a galaxy, the search for one and the legend of the surveys live in the full bar. They have to be seen without it.
  photo.before(...['chartActions', 'surveyLegend'].map($).filter(Boolean));

  // Four looks a second at where the visitor is. They read the page and draw nothing.
  let free = false, stop;
  function look() {
    if (document.hidden) return;
    const busy = body.matches('.opening-active, .loading, .has-gate'), was = free;
    free = !busy && (engine.mode === 'free' || (engine.mode === 'case' && was && !has('from-film')));
    const star = !busy && engine.mode === 'case' && !has('from-film');
    if (star !== atStar) { atStar = star; starLesson(); }
    body.classList.toggle('q-free', free);
    if (engine.mode === 'map') places.map();
    if (!free) { if (was) { release(); shut(); } return; }
    if (!was) { mark(); tell(); lesson(); wake(); }
    const now = level();
    if (now !== at) { at = now; mark(); tell(); }
    if (engine.freeStopKey !== stop) { stop = engine.freeStopKey; if (!held) flown = false; }
    places.update(at, flown);
  }
  const timer = setInterval(look, 250);
  look();
  return { travel, dispose() { clearInterval(timer); life.abort(); for (const { wait } of [lesson, starLesson, tell, wake]) clearTimeout(wait); release(); for (const node of [levels, tools, menu, photo]) node.replaceChildren(); places.dispose(); } };
}
