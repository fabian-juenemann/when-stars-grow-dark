// The free flight with quiet edges: the picture belongs to the sky. Drag turns, the wheel flies to where you look, a click travels to a
// thing, the line at the left leads from the observable universe down to Earth. The tools stand behind three words at the top. They press
// the buttons of the full bar, which stays in the page without being seen, so everything it can do is in one place.
import { createPlaces } from './free-places.js';
import { flightKey, keyLetters } from './flight-keys.js';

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
const GOLD = { mouse: 'Click a gold star to hear its story', touch: 'Tap a gold star to hear its story' };
// At a star the same keys do something else, and below it stand its possible causes and the way on. The keys come as a drawing.
const AT_STAR = {
  mouse: { keys: '', causes: 'What could this be? Click through the causes below the star', next: 'The gold button at the lower right flies to the next star' },
  touch: { keys: '', causes: 'What could this be? Tap through the causes below the star', next: 'The gold button flies to the next star' }
};

export function createFreeFlight({ engine, hud }) {
  const body = document.body, view = $('view'), has = name => body.classList.contains(name);
  const press = id => $(id)?.click(), isOn = id => $(id)?.getAttribute('aria-pressed') === 'true';
  const input = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse', lessons = [...LESSONS[input], ...hud.storyCount ? [GOLD[input]] : []];
  const levels = $('qDepth'), hint = $('qHint'), tools = $('qTools'), menu = $('qMenu'), photo = $('qPhoto');
  let at = 'galaxy', step = 0;
  // Everything that listens beyond its own buttons stops with dispose().
  const life = new AbortController(), { signal } = life;

  // The line of levels.
  let over = false;
  function tell(ms = 3500) { levels.classList.add('told'); clearTimeout(tell.wait); tell.wait = setTimeout(() => { if (!over && !levels.matches(':focus-within')) levels.classList.remove('told'); }, ms); }
  // Named under the pointer and with the keyboard as well, so that the names of the stars know it and make room.
  // A finger only taps, and after the photo mode or a star nobody has seen the pointer leave.
  for (const name of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) levels.addEventListener(name, event => { if (name.startsWith('pointer')) over = name === 'pointerenter' && event.pointerType !== 'touch'; tell(250); }, { signal });
  STOPS.forEach(([key, name], i) => {
    const button = element('button');
    button.type = 'button'; button.style.top = 100 * i / (STOPS.length - 1) + '%'; button.ariaLabel = name; button.dataset.key = key;
    button.append(element('span', '', name));
    button.addEventListener('click', event => { travel(key); if (event.detail) button.blur(); tell(); });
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

  // The line of the lessons stands beside the bar at the left, which grows with the name of a chosen kind of star, or below it where the window is narrow.
  const bar = $('storyBar'), grown = new ResizeObserver(() => { if (bar.offsetWidth) { body.style.setProperty('--bar-end', bar.offsetLeft + bar.offsetWidth + 'px'); body.style.setProperty('--bar-bottom', bar.offsetTop + bar.offsetHeight + 'px'); } });
  grown.observe(bar);
  signal.addEventListener('abort', () => grown.disconnect(), { once: true });

  // One lesson at a time. It leaves as soon as it has been done, or after seven seconds.
  let waits = 0;
  function lesson() {
    hint.classList.add('gone');
    clearTimeout(lesson.wait);
    lesson.wait = setTimeout(() => {
      if (engine.mode === 'film') return;
      // The first flight teaches the same with more time, so nothing has to say it again.
      // Its question waits for as long as the list of stars is open, and so do they.
      // The last sentence of the film comes before both.
      if (has('film-ends') || (hud.flightAsks && (has('stars-open') || ++waits < 20))) { lesson.wait = setTimeout(lesson, 400); return; }
      if (hud.flightPractice) step = lessons.length;
      // Not every kind of star has a gold one, and whoever has chosen a kind knows that stars can be visited.
      if (lessons[step] === GOLD[input] && engine.mapFilter && engine.mapFilter !== 'all') step++;
      if (step >= lessons.length) { hint.textContent = ''; return; }
      const shown = step;
      hint.textContent = lessons[shown]; hint.classList.remove('gone');
      lesson.wait = setTimeout(() => { if (engine.mode !== 'film') learnt(shown); }, 7000);
    }, step ? 700 : 0);
  }
  function learnt(n) { if (n === step) { step++; lesson(); } }

  // What there is to do at a star, one line after the other at the first three stars. A line that somebody has followed does not come again.
  const causes = $('morphDock'), onward = $('btnNextCase'), known = new Set(), used = new Set();
  const offered = { keys: () => true, causes: () => causes.checkVisibility(), next: () => onward.classList.contains('has-title') && onward.checkVisibility() };
  let atStar = null, starsLeft = 3, said = null;
  // How to move at a star is a drawing, the one of the first flight: closer and away, then around it. It comes once and nobody has to press
  // anything. Whoever leaves before its end sees it again at the next star. The fingers of a touch screen have no words of their own, so the line says what they do.
  const drawing = $(input === 'touch' ? 'flightGesture' : 'flightMoves').cloneNode(true);
  drawing.id = input === 'touch' ? 'starGesture' : 'starMoves'; drawing.hidden = false; drawing.className = '';
  drawing.innerHTML = drawing.innerHTML.replaceAll('flightWell', 'starWell').replace(/ id="flight\w+Word"/g, '');
  hint.after(drawing); keyLetters().label(drawing);
  function draw() {
    way('depth'); drawing.classList.add('on');
    draw.wait = setTimeout(() => { way('side'); draw.wait = setTimeout(() => { known.add('keys'); hush(); }, 3200); }, 3200);
  }
  function undraw() { clearTimeout(draw.wait); drawing.classList.remove('on'); }
  function way(name) {
    drawing.dataset.way = name; hint.classList.toggle('gone', input !== 'touch');
    if (input === 'touch') { hint.textContent = name === 'depth' ? 'Spread two fingers to come closer' : 'Drag to turn around the star'; drawing.classList.remove('spread', 'swipe'); drawing.classList.add(name === 'depth' ? 'spread' : 'swipe'); }
    else drawing.querySelector('.move-keys b').textContent = name === 'depth' ? 'Closer or further away' : 'Around the star';
  }
  /** The thing that the present line is about glows meanwhile. */
  function point(name = null) { said = name; if (name === 'keys') draw(); else undraw(); causes.classList.toggle('is-meant', name === 'causes'); onward.classList.toggle('is-meant', name === 'next'); }
  function starLesson() {
    clearTimeout(lesson.wait); clearTimeout(starLesson.wait);
    hint.classList.add('gone'); hint.classList.remove('star'); point();
    if (!atStar) { if (free && step < lessons.length) lesson(); return; }
    if (starsLeft <= 0) return;
    const left = new Set(Object.keys(AT_STAR[input]));
    starLesson.say = () => {
      // Behind the veil of the arrival, the photo mode and the cinema view nobody sees it.
      if (body.matches('.star-first, .hud-hidden, .cinema-view')) { starLesson.wait = setTimeout(starLesson.say, 300); return; }
      // Whoever listens to all stories needs none of it. In the first flight the keys stand here until its card comes with the way on.
      const card = $('flightTutorial'), name = [...left].find(key => !known.has(key) && offered[key]());
      if (!name || hud.playingStories || !card.hidden && (name !== 'keys' || !card.classList.contains('hushed'))) return;
      if (card.hidden && left.size === Object.keys(AT_STAR[input]).length) starsLeft--;
      for (const key of left) { left.delete(key); if (key === name) break; }
      hint.classList.add('star');
      hint.textContent = AT_STAR[input][name];
      hint.classList.remove('gone'); point(name);
      if (name !== 'keys') starLesson.wait = setTimeout(hush, 7000);
    };
    // The flight to the star comes to rest first.
    starLesson.wait = setTimeout(starLesson.say, 900);
  }
  function hush() { hint.classList.add('gone'); point(); clearTimeout(starLesson.wait); starLesson.wait = setTimeout(starLesson.say, 800); }
  function followed(name) {
    if (!atStar) return;
    known.add(name);
    if (said === name) { clearTimeout(starLesson.wait); starLesson.wait = setTimeout(hush, 1200); }
  }
  /** Closer or further away, and around the star: with the keys, the wheel or the pointer. */
  function flew(way) { if (atStar) { used.add(way); if (used.size > 1) followed('keys'); } }
  addEventListener('keydown', event => {
    const way = { w: 'depth', s: 'depth', arrowup: 'depth', arrowdown: 'depth', a: 'side', d: 'side', arrowleft: 'side', arrowright: 'side' }[flightKey(event)];
    if (way) flew(way);
  }, { signal });
  view.addEventListener('wheel', () => flew('depth'), { passive: true, signal });
  causes.addEventListener('click', () => followed('causes'), { signal });
  onward.addEventListener('click', () => followed('next'), { signal });
  const places = createPlaces(engine, hud, { travel, wake });

  // The wheel holds a flight key for as long as it turns. At a planet or a chosen galaxy the app moves closer by itself.
  let held = null, until = 0, from = null;
  function release() { if (held) engine.keys[held] = 0; held = null; }
  // Whoever takes over with a key flies on with it, and the wheel lets go first.
  addEventListener('keydown', release, { capture: true, signal });
  // While the card after the film teaches, the wheel only does what the card asks for: fly closer or back, each in its own step.
  const lets = key => !hud.flightPractice || hud.flightPractice.acceptsPinch(key === 'f' ? .9 : 1.1);
  function hold() { if (!held) return; if (performance.now() > until || engine.mode !== 'free' || !lets(held)) release(); else requestAnimationFrame(hold); }
  function wheeled(event) {
    if (engine.mode !== 'free' || event.ctrlKey) return;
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
  }
  // The name or the mark of a star belongs to the sky: after a visit the pointer often stands on one. A neighbour galaxy, or a flight to one
  // that is under way, answers the wheel at a mark first.
  addEventListener('wheel', event => { if (event.target === view || levels.contains(event.target) || event.target.closest?.('.story-name')) wheeled(event); }, { capture: true, passive: false, signal });
  addEventListener('wheel', event => { if (!event.defaultPrevented && event.target.closest?.('.sky-pin')) wheeled(event); }, { passive: false, signal });
  view.addEventListener('pointerdown', event => { from = [event.clientX, event.clientY]; if (!event.isPrimary) { learnt(1); flew('depth'); aim = null; } }, { signal });
  addEventListener('pointermove', event => {
    if (has('hud-hidden')) wake();
    if (from && event.buttons && Math.hypot(event.clientX - from[0], event.clientY - from[1]) > 60) flew('side');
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
    { name: 'Stars by cause', act: () => hud.openStars() },
    { name: 'Names in the picture', for: 'btnFreeLabels', state: state(isOn('btnFreeLabels')) },
    ...(engine.freeDomain === 'cosmic' ? [{ name: 'Measured galaxies only', for: 'btnFreeSurvey', state: state(isOn('btnFreeSurvey')) }] : []),
    { name: 'Sound', for: 'apMaster', state: state($('apMaster')?.checked) },
    // A star of the film speaks. Its words can stand below the picture.
    { name: 'Subtitles', for: 'btnCc', state: state(isOn('btnCc')) },
    { name: 'Save energy', for: 'btnEnergy', state: state(isOn('btnEnergy')) },
    { name: 'How to fly', act: () => { starsLeft = 3; used.clear(); known.clear(); hud.practiseFlight(); } },
    { name: 'Watch the story', for: 'modeFilm' },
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
    whole.textContent = on ? 'Leave ' + name.toLowerCase() : name;
  }
  const fullState = new MutationObserver(sayFull);
  fullState.observe($('btnFull'), { attributes: true, attributeFilter: ['aria-pressed', 'aria-label'] });
  signal.addEventListener('abort', () => fullState.disconnect(), { once: true });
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

  // Photo mode, the same in every view: nothing but the picture and three buttons, which leave it too after a moment. A click in the
  // picture only wakes them and never starts a journey.
  const save = element('button', 'qSave', 'Save picture'), whole = element('button', 'qWhole'), done = element('button', 'qDone', 'Show controls');
  save.type = whole.type = done.type = 'button';
  whole.addEventListener('click', event => { press('btnFull'); if (event.detail) whole.blur(); });
  save.addEventListener('click', event => { void engine.captureScreenshot(); if (event.detail) save.blur(); });
  done.addEventListener('click', () => { press('btnShowHud'); wake(); });
  photo.append(save, whole, done);
  sayFull();
  let down = null;
  addEventListener('pointerdown', event => { down = [event.clientX, event.clientY]; }, { capture: true, signal });
  addEventListener('pointerup', event => {
    if (!has('hud-hidden') || event.target !== view || !down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) >= 6) return;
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
    const star = !busy && !has('from-film') && engine.openStar || null;
    if (star !== atStar) { atStar = star; if (star) learnt(2); starLesson(); }
    body.classList.toggle('q-free', free);
    // Back in the film nothing is taught. The lines go on where they stopped, with the next visit.
    if (!free) { if (was) { clearTimeout(lesson.wait); hint.classList.add('gone'); release(); shut(); } return; }
    if (!was) { mark(); tell(); lesson(); wake(); }
    const now = level();
    if (now !== at) { at = now; mark(); tell(); }
    if (over && !levels.offsetWidth) { over = false; tell(0); }
    if (engine.freeStopKey !== stop) { stop = engine.freeStopKey; if (!held) flown = false; }
    places.update(at, flown);
    hud.starsAt(at === 'galaxy', engine.inFlight);
  }
  const timer = setInterval(look, 250);
  look();
  return { travel, dispose() { clearInterval(timer); life.abort(); for (const { wait } of [lesson, starLesson, tell, wake, draw]) clearTimeout(wait); release(); drawing.remove(); for (const node of [levels, tools, menu, photo]) node.replaceChildren(); places.dispose(); } };
}
