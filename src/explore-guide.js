import { createFlightTutorial } from './flight-tutorial.js';
import { flightKey, keyLetters } from './flight-keys.js';

// A guide describes the controls that are available in the current view.
// No camera moves, network requests or timers are needed to read a lesson.
const PROGRESS = 'gaia_doku_guide_v2';
const known = id => id === 'practice' || Object.hasOwn(lessons, id);
const LEGACY = 'gaia_doku_explore_intro_v1';

const move = [
  'Drag to look around. Hold {w} to fly forwards or {s} to go back.',
  'Drag to look around. Spread two fingers to fly forwards or pinch to go back.'
];
const zoom = [
  'Scroll with a wheel or two fingers on a trackpad to zoom.',
  'Spread two fingers to zoom in or pinch to zoom out.'
];
const study = ['star', 'Visit a star'];
const saturn = ['saturn', 'Visit Saturn'];
const galaxies = ['web', 'Find galaxies'];
const places = ['places', 'More places'];
const stars = ['star_index', 'Browse stars'];
const list = ['list', 'Stars by cause'];
const andromeda = ['view:M31', 'Andromeda'];
const quasars = ['catalogue:quasars', 'Quasars'];
const oldest = ['cmb', 'Oldest light'];
const earth = ['earth', 'Earth'];
const webb = ['jwst', 'Webb telescope'];
const alpha = ['alpha_cen', 'Alpha Centauri'];
const system = ['solar', 'Solar System'];
const galaxy = ['discover', 'Milky Way'];
const tour = ['stories', 'Star stories'];

const lessons = {
  story: {
    title: 'Your turn',
    task: 'Choose a gold ring to see how a star dimmed.',
    routes: [study, galaxies, saturn]
  },
  discover: {
    title: 'Milky Way',
    task: 'Choose a gold ring to see how a star dimmed.',
    more: 'Open Dimming stars below to visit stars of the study and see their light curves.',
    routes: [study, stars, places]
  },
  earth: {
    title: 'Earth and Gaia',
    task: 'Drag to look around. Switch between Earth and the Gaia spacecraft to see where the observations began.',
    routes: [earth, ['gaia', 'Gaia'], system]
  },
  horizon: {
    title: 'Observable Universe',
    task: 'The Milky Way sits in the middle. The points end where the survey data end. The oldest light lies behind them all.',
    routes: [['observable', 'Whole sphere'], oldest, galaxies]
  },
  web: {
    title: 'Cosmic Web',
    task: ['Click a point of light to fly in. Point at it and hold {w} to approach or {s} to back away.',
      'Tap a point of light to fly in. Spread two fingers over it to approach or pinch to back away.'],
    more: 'Use Find a galaxy to browse by shape. Choose a quasar to visit a bright galactic core.',
    routes: [andromeda, quasars, oldest]
  },
  survey: {
    title: 'Survey view',
    task: 'The colours show which survey recorded each point. Under More, switch off Measured galaxies only to fly into a model.',
    routes: [['survey', 'Show models'], quasars]
  },
  source: {
    title: 'A closer look',
    task: 'Drag to look around. The i at the right edge tells what was measured. Previous view takes you back.',
    routes: [['record', 'View measurements'], ['back', 'Go back']]
  },
  close: {
    title: 'Inside the Milky Way',
    task: ['Drag to look around. Select a marker for details.', 'Drag to look around. Tap a marker for details.'],
    more: 'Return to the Milky Way for a wider view, or open Dimming stars to explore a light curve.',
    routes: [galaxy, stars, places]
  },
  nearby: {
    title: 'Nearby galaxies',
    task: ['Drag to look around. Select a marker for details.', 'Drag to look around. Tap a marker for details.'],
    more: 'Choose another viewpoint or return to the Milky Way.',
    routes: [['view:M31:pole', 'Andromeda from above'], ['view:M33', 'Triangulum'], galaxy]
  },
  solar: {
    title: 'Solar System',
    task: 'Choose a planet below to fly there. Open Spacecraft to visit a probe.',
    more: 'Once in orbit, drag to move around the planet. Release lets you fly freely again.',
    routes: [saturn, earth, webb]
  },
  orbit: {
    title: 'In orbit',
    task: ['Drag to orbit. Scroll to zoom. Select Release to fly freely.',
      'Drag to orbit. Pinch to zoom. Tap Release to fly.'],
    routes: [system, places]
  },
  star: {
    title: 'Read the light curve',
    task: 'Lower white dots mean Gaia saw less light. Drag across the chart to follow the model.',
    routes: [['curve', 'Show curve'], ['evidence', 'How we know']]
  },
  alpha: {
    title: 'Alpha Centauri',
    task: 'Choose the close pair or Proxima, which orbits far outside it. Drag to orbit your selection.',
    routes: [['proxima', 'Visit Proxima'], ['pair', 'See the pair']]
  },
  giants: {
    title: 'Compare sizes',
    task: 'Choose an object from the list to compare its size with familiar worlds. Drag to change the view.',
    routes: [['sizes', 'Choose an object']]
  },
  object: {
    title: 'Look around',
    task: 'Drag to change the viewing angle. Use the back button to return to the view you left.',
    routes: [alpha, list]
  }
};

export const destinations = [
  ['Study stars', [stars, list, ['film_stars', 'Film stars']]],
  ['Milky Way', [galaxy, alpha, ['sgr_a', 'Black hole']]],
  ['Cosmic Web', [galaxies, andromeda, quasars]],
  ['Solar System', [system, saturn, webb]]
];

function words(text, touch) {
  return Array.isArray(text) ? text[Number(touch)] : text;
}

export function guideLesson(level, { touch = false, markers = true, canReturn = true } = {}) {
  const entry = lessons[level] || lessons.discover;
  const home = level === 'story' || level === 'discover';
  let task = keyLetters().fill(words(entry.task, touch));
  let routes = entry.routes;
  if (!markers && (home || level === 'solar')) {
    task = home ? 'Open Dimming stars below. Under More, turn on Names in the picture to see the gold rings.'
      : 'Choose a destination below. Under More, turn on Names in the picture to find planets in the sky.';
  }
  if (!markers && (level === 'nearby' || level === 'close')) {
    task = 'Under More, turn on Names in the picture for details. Drag to look around.';
  }
  if (level === 'source' && !canReturn) {
    task = 'Drag to look around. The i at the right edge tells what was measured.';
    routes = [routes[0], galaxies];
  }
  const orbit = ['orbit', 'star', 'alpha', 'giants', 'object'].includes(level);
  const controls = keyLetters().fill(words(orbit ? zoom : move, touch));
  return { title: entry.title, task, more: entry.more, routes, controls, home, orbit };
}

// Remember only lessons actually shown. The old one-line hint never taught
// the handover after the film, so it cannot suppress that invitation.
export function guideProgress(storage) {
  const seen = new Set();
  try {
    if (storage?.getItem(LEGACY) === '1') seen.add('discover');
    for (const id of (storage?.getItem(PROGRESS) || '').split(',')) {
      if (id === 'skip' || known(id)) seen.add(id);
    }
  } catch { /* The guide also works without persistent site data. */ }
  function save() {
    try { storage?.setItem(PROGRESS, [...seen].join(',')); } catch {}
  }
  return {
    offer: id => known(id) && !seen.has('skip') && !seen.has(id),
    mark(id) {
      if (!known(id) || seen.has(id)) return;
      seen.add(id);
      if (id === 'story' || id === 'practice') seen.add('discover');
      save();
    },
    get skipped() { return seen.has('skip'); },
    skip() { seen.add('skip'); save(); },
    restart() { seen.clear(); try { storage?.setItem(LEGACY, '0'); } catch {} save(); }
  };
}

// The film and the preflight rendering pass visit many of these scenes.
// Only settled, interactive views can offer a tip.
export function flightLesson(stop, domain, focus, selected, survey, picking) {
  if (focus) return 'orbit';
  if (domain === 'solar') return 'solar';
  if (domain === 'earthGaia') return 'earth';
  if (selected) return 'source';
  if (survey) return 'survey';
  // A close approach limits the camera speed. Return to an overview before
  // teaching normal flight, even when the object is inside the Milky Way.
  if (stop === 'located' || /^(?:nebula|find|visit):/.test(stop)) return 'close';
  if (stop?.startsWith('view:') || ['M31', 'M33', 'LMC', 'SMC', 'lmc', 'local_group'].includes(stop)) return 'nearby';
  if (stop === 'observable' || stop === 'cmb') return 'horizon';
  if (picking || stop === 'web' || stop === 'virgo' || stop === 'virgo_core') return 'web';
  return 'discover';
}

/** tips: whether a new place may explain itself without being asked. The guide opens either way. */
export function createExploreGuide({ navigate, openGuide, markersVisible, mode, rehearsing, release, quiet, tells, voice, talking, tips = true, stars = 0 }) {
  const byId = id => document.getElementById(id);
  const tip = byId('exploreHint');
  const dialog = byId('exploreIntro');
  const status = byId('guideStatus');
  const helpButton = byId('btnHelpGuide');
  const input = matchMedia('(pointer: coarse), (hover: none)');
  const short = matchMedia('(max-height: 740px)');
  function placeCaseTip() {
    const slot = byId('caseGuideSlot');
    if (!slot) return;
    // On a low screen the chart lesson must come before the chart, but not between
    // the facts and their class. Every other tip waits below the actions, so the
    // choices stay in the first view.
    const next = byId('caseEvidence'), facts = byId('caseClassSecond');
    if (short.matches && tip.dataset.lesson === 'star') {
      if (facts.nextElementSibling !== slot) facts.after(slot);
    } else if (next.previousElementSibling !== slot) next.before(slot);
  }
  let storage;
  try { storage = window.localStorage; } catch {}
  const progress = guideProgress(storage);
  let current = null, enabled = false, afterStory = false, teachFlight = false;
  const practice = createFlightTutorial({
    input, quiet, release, stars, tells, voice, talking,
    finish(cancelled) {
      // An interrupted flight must not immediately replace the tutorial
      // with another invitation. A new navigation enables tips again.
      if (cancelled) enabled = false;
    }
  });
  /** hello: whoever comes from the film is asked first whether to fly along. */
  function practise(hello = false) {
    hide();
    enabled = asked = true;
    progress.mark('practice');
    const returnHome = current !== 'discover';
    practice.start(returnHome, hello);
    if (returnHome) navigate('discover');
  }
  // Whoever comes from the film or from the start screen is asked whether to fly along, once with every load of the page, as soon as the
  // free flight stands still at the Milky Way. Nothing from an earlier visit holds it back. asking: the card is on its way.
  let lessonDue = false, asking = false, asked = false;
  function firstFlight() {
    if (!lessonDue || current !== 'discover' || mode() !== 'free') return;
    lessonDue = false;
    if (asked) return;
    asking = true;
    // Whoever has opened something by then is on the way already. The question waits until the list of stars is closed.
    setTimeout(function ask() {
      if (current === 'discover' && document.body.classList.contains('stars-open')) { setTimeout(ask, 1000); return; }
      // The last sentence of the film is spoken first, and the question follows at once.
      if (current === 'discover' && mode() === 'free' && (document.body.classList.contains('film-ends') || talking())) { setTimeout(ask, 150); return; }
      asking = false;
      if (current === 'discover' && mode() === 'free' && !rehearsing() && !practice.active && !blocked() && byId('qMenu')?.hidden !== false) practise(true);
    }, 1000);
  }
  let events, pending, frame, waiting, modeKey;
  function lesson(level = current) {
    return guideLesson(level, {
      touch: input.matches,
      markers: markersVisible(),
      canReturn: !!byId('chartBack') && !byId('chartBack').hidden
    });
  }
  function routes(parent, list) {
    const buttons = list.map(([id, name]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.guideAction = id;
      button.textContent = name;
      return button;
    });
    parent.replaceChildren(...buttons);
  }
  function renderTip(level) {
    const page = lesson(level);
    byId('tipTitle').textContent = page.title;
    byId('btnExploreHint').textContent = page.home ? 'Where next?' : 'Full guide';
    const message = (page.home ? page.controls + ' ' : '') + page.task;
    byId('exploreHintMessage').textContent = message;
    // The star drawer already has a permanent How we know button.
    routes(byId('tipRoutes'), level === 'star' ? page.routes.filter(([id]) => id !== 'evidence') : page.routes);
    tip.dataset.lesson = level;
    placeCaseTip();
    status.textContent = page.title + '. ' + message;
  }
  function cancelWait() {
    pending = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    waiting?.disconnect();
    waiting = null;
    document.removeEventListener('visibilitychange', attempt);
    document.removeEventListener('close', attempt, true);
  }
  function hide() {
    cancelWait();
    if (tip.hidden) return;
    events?.abort();
    events = null;
    tip.hidden = true;
    status.textContent = '';
  }
  function focusTarget() {
    if (mode() === 'case') return byId('btnCloseCase');
    return byId('qMore') || byId('btnFreeGuide');
  }
  function dismiss() {
    if (tip.hidden) return false;
    const restore = tip.contains(document.activeElement);
    hide();
    if (restore) focusTarget()?.focus({ preventScroll: true });
    return true;
  }
  function blocked() {
    return document.hidden || byId('app').inert || !dialog.hidden ||
      (modeKey === 'case' && byId('caseDrawer').classList.contains('is-compact')) ||
      document.body.matches('.cinema-view, .hud-hidden, .has-gate') ||
      document.querySelector('dialog[open], #helpPopover:not([hidden]), #audioPopover:not([hidden])');
  }
  function attempt() {
    if (!pending || rehearsing() || modeKey !== mode()) return;
    if (blocked()) {
      // Only listen while an invitation is waiting behind another surface.
      if (waiting) return;
      waiting = new MutationObserver(attempt);
      for (const [node, attribute] of [[document.body, 'class'], [byId('app'), 'inert'],
          [byId('helpPopover'), 'hidden'], [byId('audioPopover'), 'hidden'], [byId('caseDrawer'), 'class']]) {
        if (node) waiting.observe(node, { attributes: true, attributeFilter: [attribute] });
      }
      document.addEventListener('visibilitychange', attempt);
      document.addEventListener('close', attempt, true);
      return;
    }
    const { level, fromStory } = pending;
    cancelWait();
    if (level === 'practice') {
      if (fromStory) progress.mark('story');
      practise();
      return;
    }
    byId(modeKey + 'GuideSlot').append(tip);
    renderTip(level);
    tip.hidden = false;
    progress.mark(level);
    events = new AbortController();
    const { signal } = events;
    if (modeKey === 'case') {
      short.addEventListener('change', placeCaseTip, { signal });
    }
    // Do not eat the action that teaches the visitor how the controls work.
    document.addEventListener('click', event => {
      if (!tip.contains(event.target)) hide();
    }, { capture: true, signal });
    for (const type of ['pointerdown', 'wheel']) {
      byId('view').addEventListener(type, hide, { passive: true, signal });
    }
    document.addEventListener('keydown', event => {
      if (!event.altKey && !event.ctrlKey && !event.metaKey &&
          /^(?:[wasdq]|arrow(?:left|right|up|down))$|^[egh?]$/i.test(flightKey(event)) &&
          !event.target?.matches?.('input, textarea, select, [contenteditable=true]')) hide();
    }, { signal });
    input.addEventListener('change', () => renderTip(level), { signal });
  }
  function arrive(level) {
    if (rehearsing()) return;
    hide();
    current = level;
    modeKey = mode();
    helpButton.hidden = !['free', 'case'].includes(modeKey);
    if (practice.active) {
      if (practice.arrive(level, modeKey)) return;
      practice.stop(false, false);
    }
    firstFlight();
    if (!tips || !level || !enabled || !dialog.hidden) return;
    const home = level === 'discover';
    const offer = teachFlight && home && progress.offer('practice') ? 'practice'
      : afterStory && home ? 'story' : level;
    const fromStory = afterStory;
    afterStory = teachFlight = false;
    if (!progress.offer(offer)) return;
    pending = { level: offer, fromStory };
    frame = requestAnimationFrame(attempt);
  }
  function fullPage(container, overview = false) {
    container.replaceChildren();
    function row(name, items) {
      const label = document.createElement('h4');
      const group = document.createElement('div');
      group.className = 'guide-routes';
      label.textContent = name;
      if (name) container.append(label);
      routes(group, items);
      container.append(group);
    }
    if (overview) {
      for (const [name, items] of destinations) row(name, items);
      row('More to explore', [['giants', 'Giants'], ['nebulae', 'Nebulae'], ['places', 'All places']]);
    } else {
      const page = lesson();
      const p = document.createElement('p');
      p.textContent = page.task + (page.more ? ' ' + page.more : '');
      container.append(p);
      row('', page.routes);
    }
  }
  function activate(event) {
    const action = event.target.closest('[data-guide-action]')?.dataset.guideAction;
    if (!action) return;
    hide();
    navigate(action);
  }
  // A shared link should show the requested view untouched. A subsequent
  // navigation by the visitor is a fresh invitation to explain a new area.
  for (const id of ['modeFree', 'freeBar', 'destinations', 'starIndex']) {
    byId(id).addEventListener('click', () => { enabled = true; }, { capture: true });
  }
  // A fresh selection in the sky after End tutorial is also a navigation.
  byId('explorePins').addEventListener('click', () => { enabled = true; }, { capture: true });
  byId('view').addEventListener('pointerdown', () => { enabled = true; }, { passive: true });
  tip.addEventListener('click', activate);
  dialog.addEventListener('click', activate);
  byId('btnDismissExploreHint').addEventListener('click', dismiss);
  byId('btnExploreHint').addEventListener('click', () => openGuide(lesson().home));
  helpButton.addEventListener('click', () => {
    if (!byId('helpPopover').hidden) byId('btnHelp').click();
    openGuide(false);
  });
  return {
    /** from: 'film', 'start' or nothing. The first two ask whether to fly along. */
    activate(from = '', flight = true) {
      enabled = true;
      afterStory = from === 'film';
      teachFlight = flight;
      lessonDue = from === 'film' || from === 'start';
      firstFlight();
    },
    practice, practise,
    arrive, dismiss, hide, focusTarget, lesson, fullPage,
    /** The first flight is about to ask, so nothing else explains the same. */
    get asking() { return (lessonDue && !asked) || asking; },
    get open() { return practice.active || !tip.hidden; },
    get skipped() { return progress.skipped; },
    get level() { return current; },
    toggleTips() {
      if (progress.skipped) {
        progress.restart();
        enabled = true;
        arrive(current);
      } else {
        progress.skip();
        status.textContent = 'Tips off. Open Guide to restore them.';
      }
    }
  };
}
