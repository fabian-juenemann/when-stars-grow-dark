import { flightKey, keyLetters } from './flight-keys.js';

// Whoever has just seen the film has never flown. Each step shows the movement as a drawing, waits until the visitor has made it, and
// then points at the thing to click: a star, the way back from it, the edge of the universe and the way home.
// The first three steps use motion accepted by the flight controller. A page scroll, a key press without travel or a drifting camera
// cannot pass. 'hello' comes before these steps and 'done' after them.
const steps = ['look', 'in', 'back', 'star', 'leave', 'out', 'home'], motions = 3;
/** The button of the line of levels to press, and the lesson that the guide reports on arrival there. */
const journeys = { out: ['observable', 'horizon'], home: ['galaxy', 'discover'] };
// How far to fly, as a share of the distance to what lies ahead. Far enough to feel the motion for a few seconds, and back again
// to a view in which the rings of the stars are in reach.
const reach = { in: .45, back: .42 };

export function movementGoal(name) {
  let x = 0, y = 0;
  return (turn, pitch = 0) => {
    if (!Number.isFinite(turn) || !Number.isFinite(pitch)) return 0;
    if (name === 'look') {
      x += turn;
      y += pitch;
      return Math.min(1, Math.hypot(x, y) / .12);
    }
    if (!reach[name]) return 0;
    x = Math.max(0, x + (name === 'in' ? turn : -turn));
    return Math.min(1, x / reach[name]);
  };
}

const number = n => n.toLocaleString('en-GB');
/** list: the ring stands around "Star stories", because no gold star of the sky is in reach. back: the words on the way out of a star. */
export function flightPrompt(name, touch, { list = false, stars = 0, back = 'Free Flight', keys = keyLetters() } = {}) {
  const select = touch ? 'Tap' : 'Click', all = stars ? `You can visit ${number(stars)} stars. ` : '';
  switch (name) {
    case 'hello': return ['Now you explore',
      'You can fly to every place yourself. A first flight shows you how. It takes about two minutes.'];
    case 'look': return ['Look around', touch
      ? 'Drag the sky with one finger to turn.'
      : 'Hold the mouse button down and drag the sky.'];
    case 'in': return ['Fly closer', touch
      ? 'Spread two fingers on the sky to fly forwards.'
      : keys.fill('Hold {w} or the up arrow, or turn the mouse wheel forwards. On a touchpad, slide two fingers.')];
    case 'back': return ['Fly back', touch
      ? 'Pinch two fingers together to fly backwards.'
      : keys.fill('Hold {s} or the down arrow, or turn the mouse wheel backwards. On a touchpad, slide two fingers the other way.')];
    case 'star': return ['Visit a star', all + 'The gold ones tell their story. ' + select + (list ? ' this button to fly to the first one.' : ' this one to fly there.')];
    case 'leave': return ['Stay as long as you like', `When you want to go on, ${select.toLowerCase()} \u201c${back}\u201d.`];
    case 'out': return ['Fly to the edge', `This line shows how far from Earth you are. ${select} \u201cThe observable universe\u201d to fly there.`];
    case 'home': return ['Fly home', `This is as far as anyone can see. ${touch ? 'A tap on the line' : 'The mouse at the line'} shows the names at any time. ${select} \u201cThe Milky Way\u201d to fly back.`];
    case 'done': return ['You can go anywhere', '\u201cStar stories\u201d leads through all the gold stars. The line at the left and ' + (touch ? 'the search' : '\u201cAll places\u201d') + ' take you anywhere.'];
  }
}
const travels = {
  start: ['Back to the Milky Way', 'The first flight starts there.'],
  star: ['On the way', 'You are flying to a real star.'],
  out: ['On the way out', 'The Milky Way falls behind you.'],
  home: ['On the way home', 'Back to the Milky Way.']
};

// The middle of the picture belongs to the object on show. Keep the card in a
// corner, first the lower left beside the dock that the later steps point to.
// It never covers the target and avoids open panels. Beside a short dock it
// shares the dock's lower edge, otherwise it sits just above it.
const corners = ['low left', 'low right', 'high left', 'high right'];
const shared = (a, b, gap) =>
  Math.max(0, Math.min(a.right, b.right + gap) - Math.max(a.left, b.left - gap)) *
  Math.max(0, Math.min(a.bottom, b.bottom + gap) - Math.max(a.top, b.top - gap));

export function placeCard({ width, height, card, side = 18, gap = 12, head = 0, dock = null,
  avoid = [], target = null, corner = null }) {
  // On an upright phone both sides meet. Centre the card within thumb reach.
  const upright = width - 2 * side < card.width * 1.35;
  let best = null;
  for (const name of corners) {
    if (upright && name.endsWith('right')) continue;
    const left = Math.round(upright ? (width - card.width) / 2
      : name.endsWith('left') ? side : width - side - card.width);
    const right = left + card.width;
    const beside = dock && (right + gap <= dock.left || left - gap >= dock.right);
    const floor = !dock ? height - gap : beside ? dock.bottom : dock.top - gap;
    // The sound and caption controls stay clear, even on a very short screen.
    const top = Math.max(Math.ceil(head + gap),
      name.startsWith('low') ? Math.floor(floor - card.height) : 0);
    const box = { left, top, right, bottom: top + card.height };
    if (target && shared(box, target, 10)) continue;
    let cost = dock ? shared(box, dock, 0) : 0;
    for (const panel of avoid) cost += shared(box, panel, 6);
    // Do not wander between free corners while a step is on screen.
    if (!best || cost < best.cost || (cost === best.cost && name === corner)) {
      best = { corner: name, left, top, cost };
    }
  }
  return best;
}

// A thin line leads the eye from the card to the control. It starts at the rim
// of the card and stops short of the ring, or of the star's name if that stands
// in between. Null if both already touch.
export function leadLine(card, target, round = false, name = null) {
  const near = (value, low, high) => Math.max(low, Math.min(high, value));
  const leave = (box, x, y, dx, dy) => Math.min(
    dx ? ((dx > 0 ? box.right : box.left) - x) / dx : Infinity,
    dy ? ((dy > 0 ? box.bottom : box.top) - y) / dy : Infinity);
  const cx = (target.left + target.right) / 2, cy = (target.top + target.bottom) / 2;
  const x = near(cx, card.left + 18, card.right - 18), y = near(cy, card.top + 18, card.bottom - 18);
  const angle = Math.atan2(cy - y, cx - x), dx = Math.cos(angle), dy = Math.sin(angle);
  const from = leave(card, x, y, dx, dy);
  let rim = round ? (target.right - target.left) / 2 : leave(target, cx, cy, -dx, -dy);
  if (name) {
    const span = (low, high, step) => step ? [low / step, high / step].sort((a, b) => a - b) : low <= 0 && high >= 0 ? [-Infinity, Infinity] : [Infinity, Infinity];
    const [x0, x1] = span(name.left - 4 - cx, name.right + 4 - cx, -dx), [y0, y1] = span(name.top - 4 - cy, name.bottom + 4 - cy, -dy);
    const out = Math.min(x1, y1);
    if (Math.max(x0, y0, 0) < out && Number.isFinite(out)) rim = Math.max(rim, out);
  }
  const length = Math.hypot(cx - x, cy - y) - rim - 8 - from;
  return length < 6 ? null : { left: x + dx * from, top: y + dy * from, length, angle };
}

const glyphs = {
  look: '<rect x="17" y="9" width="14" height="24" rx="7"/><path d="M24 13v5M3 23h10M7 19l-4 4 4 4m34-8 4 4-4 4m-6-4h10"/>',
  swipe: '<circle cx="24" cy="24" r="6"/><path d="M3 24h10M7 20l-4 4 4 4m34-8 4 4-4 4m-6-4h10"/>',
  pinch: '<circle cx="12" cy="36" r="4"/><circle cx="36" cy="12" r="4"/><path d="M42 6L27 21m0-7v7h7M6 42l15-15m-7 0h7v7"/>',
  spread: '<circle cx="18" cy="30" r="4"/><circle cx="30" cy="18" r="4"/><path d="M35 13l7-7m-7 0h7v7M13 35l-7 7m7 0H6v-7"/>',
  discover: '<g transform="rotate(-32 24 24)"><ellipse cx="24" cy="24" rx="20" ry="10"/><ellipse cx="24" cy="24" rx="11" ry="5"/><circle cx="24" cy="24" r="2" fill="currentColor"/></g>',
  star: '<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="5" fill="currentColor"/><path d="M24 4v5m0 30v5"/>',
  leave: '<path d="M40 24H9m12-12L9 24l12 12"/>',
  out: '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="2.500" fill="currentColor"/><path d="M24 17V9m-4 4 4-4 4 4M17 24H9m4-4-4 4 4 4M31 24h8m-4-4 4 4-4 4M24 31v8m-4-4 4 4 4-4"/>',
  check: '<circle cx="24" cy="24" r="19"/><path d="M15 25l6.500 6.500L34 18"/>'
};
Object.assign(glyphs, { hello: glyphs.discover, home: glyphs.discover, done: glyphs.check });

function icon(name, touch) {
  if (!touch && reach[name]) return '<kbd>' + keyLetters().of(name === 'in' ? 'w' : 's').replace('<', '&lt;') + '</kbd>';
  const id = touch ? ({ look: 'swipe', in: 'spread', back: 'pinch' }[name] || name) : name;
  return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    glyphs[id] + '</svg>';
}


/** pause: how long a finished movement stands before the next task. look: how long a star has the picture to itself. tells: true while a star tells its story.
 * voice: speaks the line of a step, or falls silent without one. talking: true while such a line is on its way. */
export function createFlightTutorial({ input, release, quiet, finish, stars = 0, pause = 900, look = 10000, tells = () => false, voice = () => {}, talking = () => false }) {
  const byId = id => document.getElementById(id);
  const app = byId('app');
  const root = byId('flightTutorial');
  const card = byId('flightCard');
  const spot = byId('flightSpot');
  const lead = byId('flightLead');
  const moves = byId('flightMoves');
  const title = byId('flightTitle');
  const task = byId('flightInstruction');
  const close = byId('endFlight');
  const skip = byId('skipFlightStep');
  const go = byId('flightGo');
  const alone = byId('flightAlone');
  const sound = byId('btnSound');
  const captions = byId('btnCc');
  // A direct master switch leaves the sky and the task clear, even on a phone.
  // Restore the mixer's own name and popup semantics on every exit.
  let restoreSound;
  function useMasterSwitch() {
    const saved = ['title', 'aria-label', 'aria-haspopup', 'aria-expanded', 'aria-controls']
      .map(key => [key, sound.getAttribute(key)]);
    for (const [key] of saved) sound.removeAttribute(key);
    sound.title = 'Toggle sound (M)';
    sound.setAttribute('aria-label', 'Sound');
    return () => {
      for (const [key, value] of saved) {
        if (value == null) sound.removeAttribute(key);
        else sound.setAttribute(key, value);
      }
    };
  }
  const progress = byId('flightProgress');
  const status = byId('guideStatus');
  // Open panels and labels that keep their place while the card finds its own.
  const panels = ['solarCard', 'nebulaCard', 'surveyLegend', 'qTools', 'storyBar', 'qDepth', 'viewInfoPanel', 'qAsk', 'caseDrawer', 'morphDock', 'subtitleWrap'].map(byId).filter(Boolean);
  // travel: the journey that is under way, a key of travels. rests: a finished movement stands for a moment.
  let index, name, travel, rests, timer, target, goal, lastTick, shownAt, events, frame, layout, pins, corner;
  let previousDescription, keyboard, words;
  const moving = () => index >= 0 && index < motions && !travel && !rests;
  const photo = () => document.body.matches('.hud-hidden, .cinema-view');
  // At a star and at the end the page belongs to the visitor again.
  const loose = () => name === 'leave' || name === 'done';
  const walk = () => byId('storyWalk');
  const inList = () => !!target && !target.classList.contains('story-name');

  function setTarget(next) {
    if (target === next) return;
    if (target) {
      target.classList.remove('flight-target');
      if (previousDescription == null) target.removeAttribute('aria-describedby');
      else target.setAttribute('aria-describedby', previousDescription);
    }
    target = next;
    if (target) {
      previousDescription = target.getAttribute('aria-describedby');
      target.classList.add('flight-target');
      target.setAttribute('aria-describedby', 'flightInstruction');
    }
    // Without a dark veil the other rings step back, so one stands out.
    app.classList.toggle('practise-star', !!target?.classList.contains('story-name'));
  }

  function paint() {
    const touch = input.matches, step = index >= 0 && index < steps.length;
    const [heading, text] = travel ? travels[travel] : rests ? ['That is it', ''] : flightPrompt(name, touch,
      { list: name === 'star' && inList(), stars, back: byId('btnCloseCaseLabel')?.textContent.trim() || undefined });
    title.textContent = heading;
    task.textContent = text;
    byId('flightIcon').innerHTML = icon(travel ? 'discover' : rests ? 'check' : name, touch);
    // The sky shows the gesture itself until the first movement arrives.
    byId('flightGesture').className = !moving() || !touch ? '' : name === 'look' ? 'swipe' : name === 'in' ? 'spread' : 'pinch';
    moves.hidden = !moving() || touch;
    byId('flightKeyWord').textContent = keyLetters().fill(name === 'back' ? 'Hold {s}' : 'Hold {w}');
    byId('flightWheelWord').textContent = name === 'back' ? 'Wheel backwards' : 'Wheel forwards';
    byId('flightNumber').textContent = step ? index + 1 + ' / ' + steps.length : '';
    status.textContent = 'First flight. ' + (step ? 'Step ' + (index + 1) + ' of ' + steps.length + '. ' : '') + heading + '. ' + text;
  }

  // What the visitor has to press now, or null if it is not on the screen.
  function wanted(room) {
    if (travel || rests || !events) return null;
    const { width, height, head } = room;
    const within = node => { const r = node?.getBoundingClientRect(); return r?.width && r.height ? node : null; };
    if (name === 'leave') return within(byId('btnCloseCase'));
    if (name === 'done') return within(walk());
    if (journeys[name]) return within(document.querySelector(`#qDepth [data-key="${journeys[name][0]}"]`));
    if (name !== 'star') return null;
    let next = null, best = Infinity;
    for (const pin of document.querySelectorAll('#storyNames .story-name.on')) {
      const box = pin.getBoundingClientRect();
      if (!box.width || box.left < 0 || box.top < head || box.right > width || box.bottom > height) continue;
      // Prefer a ring that leaves the card where it is.
      const fit = placeCard({ ...room, target: box });
      if (!fit) continue;
      if (pin === target) return pin;
      const score = corners.indexOf(fit.corner);
      if (score < best) { best = score; next = pin; }
    }
    // Without a ring in reach the button of the walk leads to a star.
    return next || within(walk());
  }

  function locate() {
    frame = 0;
    // While the picture stands alone, nothing is searched and no step passes by.
    if (!events || photo()) return;
    const width = root.clientWidth, height = root.clientHeight;
    const inset = getComputedStyle(root);
    let head = Math.ceil(document.querySelector('.topbar').getBoundingClientRect().bottom);
    const seen = el => { const r = el?.getBoundingClientRect(); return r?.width && r.height ? r : null; };
    // On an upright phone the card is as wide as the picture. It stays below search, full screen and the menu.
    const tools = width < 560 && seen(byId('qTools'));
    if (tools && tools.bottom < height / 3) head = Math.max(head, Math.ceil(tools.bottom));
    const room = {
      width, height, corner, head,
      card: card.getBoundingClientRect(),
      side: parseFloat(inset.paddingLeft) || 0,
      gap: parseFloat(inset.paddingBottom) || 0,
      dock: seen(byId('qRow')),
      // The names of the line reach further into the picture than the line itself.
      avoid: [...panels, ...(journeys[name] || name === 'done' ? document.querySelectorAll('#qDepth span') : [])].map(seen).filter(Boolean)
    };
    const next = wanted(room);
    if (!next && !travel && !rests && (name === 'star' || journeys[name])) {
      // The edges of the picture come back a moment after a journey. Without the button there is nothing to teach here.
      if (performance.now() - shownAt > 6000) { pass(); return; }
      clearTimeout(timer);
      timer = setTimeout(reflow, 250);
    }
    if (next !== target) {
      const wasList = inList();
      const followFocus = keyboard && target && document.activeElement === target;
      setTarget(next);
      if (followFocus) (target || root).focus({ preventScroll: true });
      if (name === 'star' && wasList !== inList()) paint();
    }
    const box = target?.getBoundingClientRect();
    let place = placeCard({ ...room, target: box }) || placeCard(room);
    corner = place.corner;
    // The first and the last card stand in the middle, above the row of places.
    if (name === 'hello') place = { left: Math.round((width - room.card.width) / 2),
      top: Math.max(head + room.gap, Math.round((room.dock ? room.dock.top : height) - room.gap - room.card.height)) };
    card.style.left = place.left + 'px';
    card.style.top = place.top + 'px';
    // On a narrow screen the card reaches across the middle, so the fingertips move above it.
    const under = place.left < width / 2 && place.left + room.card.width > width / 2;
    byId('flightGesture').style.top = under ? Math.min(height * 0.62, place.top - 92) + 'px' : '';
    // The drawn keys and the mouse stand below the object, clear of the card and of the row of places.
    const drawn = seen(moves);
    if (drawn) {
      const meets = place.left < (width + drawn.width) / 2 + 14 && place.left + room.card.width > (width - drawn.width) / 2 - 14;
      const floor = Math.min(room.dock ? room.dock.top : height, meets && place.top > height / 2 ? place.top : height) - 12;
      moves.style.top = Math.round(Math.max(head + 8, Math.min(height * .6, floor - drawn.height))) + 'px';
    }
    if (box) {
      spot.style.cssText = 'left:' + (box.left - 5) + 'px;top:' + (box.top - 5) +
        'px;width:' + (box.width + 10) + 'px;height:' + (box.height + 10) + 'px';
    } else spot.removeAttribute('style');
    const ring = !!target && (target.classList.contains('story-name') || !!journeys[name]);
    spot.classList.toggle('is-ring', ring);
    const words = ring ? target.querySelector('span')?.getBoundingClientRect() : null;
    // On an upright phone a line from the last card to the walk would run through all the names at the left. The frame is enough there.
    const line = box && !(name === 'done' && width < 560) && leadLine({ left: place.left, top: place.top,
      right: place.left + room.card.width, bottom: place.top + room.card.height }, box, ring, words?.width ? words : null);
    if (line) {
      lead.style.cssText = 'left:' + line.left.toFixed(1) + 'px;top:' + line.top.toFixed(1) +
        'px;width:' + line.length.toFixed(1) + 'px;rotate:' + line.angle.toFixed(4) + 'rad';
    } else lead.removeAttribute('style');
  }

  // The card comes first and the voice a moment later. It never cuts off the line before, and behind the photo mode it waits.
  function tell() {
    clearTimeout(words);
    if (events && !travel && !rests) words = setTimeout(function speak() { if (photo() || talking() || tells()) words = setTimeout(speak, 200); else voice(name); }, 700);
  }

  function reflow() {
    if (!frame) frame = requestAnimationFrame(locate);
  }
  function show() {
    name = index < 0 ? 'hello' : steps[index] ?? 'done';
    clearTimeout(timer);
    root.dataset.step = name;
    root.classList.toggle('travelling', !!travel);
    root.classList.toggle('settled', !!rests);
    root.classList.remove('hushed');
    app.classList.toggle('practising', !loose());
    app.classList.toggle('practise-sky', moving());
    app.classList.toggle('practise-line', !!journeys[name] && !travel && !rests);
    root.classList.toggle('sky', moving() || rests || !!travel || name === 'hello');
    root.classList.remove('begun');
    const choice = name === 'hello' || name === 'done';
    go.parentElement.hidden = !choice;
    go.textContent = name === 'done' ? 'Start exploring' : 'Show me how';
    alone.hidden = name === 'done';
    close.hidden = progress.hidden = choice;
    skip.hidden = choice || !!travel || rests;
    goal = movementGoal(name);
    lastTick = 0;
    shownAt = performance.now();
    corner = null;
    Array.from(progress.children).forEach((part, i) => {
      part.className = i === index ? 'current' : '';
      part.style.setProperty('--fraction', i < index || (rests && i === index) ? 1 : 0);
    });
    setTarget(null);
    pins?.disconnect();
    pins = null;
    clearTimeout(words);
    if (name === 'leave') {
      // First the star and its story, then the way back from it. On a phone the card would lie on the spoken words.
      root.classList.add('hushed');
      const speak = () => { if (tells()) { timer = setTimeout(speak, 500); return; } root.classList.remove('hushed'); paint(); reflow(); tell(); };
      timer = setTimeout(speak, look);
      return;
    }
    paint();
    locate();
    if (!events) return;
    tell();
    if (keyboard && !moving()) (target || root).focus({ preventScroll: true });
    if (!moving() && !rests) {
      pins = new MutationObserver(reflow);
      for (const id of ['storyNames', 'qRow']) pins.observe(byId(id), { subtree: true, childList: true, attributes: true,
        attributeFilter: ['hidden', 'style', 'class'] });
    }
  }

  function advance(to) {
    rests = false;
    travel = null;
    index = to;
    show();
  }
  /** On without this step. Without the star there is no way back from it, and without the edge no way home. */
  function pass() { advance(name === 'star' || name === 'out' ? index + 2 : index + 1); }
  /** A finished movement stands for a moment, so that the next task does not fall into it. */
  function next() {
    release(false);
    rests = true;
    show();
    timer = setTimeout(() => advance(index + 1), pause);
  }
  // Behind the photo mode and the cinema view the lesson waits, and the visitor moves as always.
  function record(a, b) {
    if (!moving() || photo()) return;
    const tick = Math.floor(goal(a, b) * 24);
    if (tick >= 24) { next(); return; }
    if (tick === lastTick) return;
    lastTick = tick;
    root.classList.add('begun');
    progress.children[index].style.setProperty('--fraction', tick / 24);
    // Whoever stops half way sees the drawing again.
    clearTimeout(timer);
    timer = setTimeout(() => root.classList.remove('begun'), 2500);
  }

  function stop(cancelled, restore = true) {
    if (!events) return;
    events.abort();
    events = null;
    clearTimeout(timer);
    clearTimeout(words);
    voice(null);
    layout?.disconnect();
    pins?.disconnect();
    pins = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    setTarget(null);
    restoreSound();
    app.classList.remove('practising', 'practise-sky', 'practise-line');
    root.hidden = true;
    status.textContent = '';
    release(cancelled && !!travel);
    finish(cancelled);
    if (restore) byId('qMore')?.focus({ preventScroll: true });
  }

  function key(event) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const k = event.key.toLowerCase(), fly = flightKey(event);
    // The whole screen and the photo mode work at any time. In the photo mode nobody sees the lesson, so it waits.
    if (k === 'f' || k === 'h' || photo() && !(travel && /^(?:[wasdq ]|arrow\w+)$/.test(fly))) return;
    // At a star every key keeps its own meaning. Escape leads back from there and so does the lesson.
    if (name === 'leave' || name === 'done' && event.key === 'Tab') return;
    if (k === 'escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      stop(name !== 'done');
      return;
    }
    if (k === 'tab') {
      keyboard = true;
      const items = [go.parentElement.hidden ? null : go, alone.hidden || go.parentElement.hidden ? null : alone, target, close, captions, sound, skip]
        .filter(item => item && !item.hidden && item.checkVisibility?.() !== false);
      const n = items.indexOf(document.activeElement);
      const next = n === -1 ? (event.shiftKey ? items.length - 1 : 0)
        : (n + (event.shiftKey ? -1 : 1) + items.length) % items.length;
      event.preventDefault();
      items[next].focus({ preventScroll: true });
      return;
    }
    if ((k === ' ' || k === 'enter') &&
        [go, alone, close, skip, target, captions, sound].includes(event.target)) {
      keyboard = true;
      return;
    }
    // Whoever flies on at the last card has understood it.
    if (name === 'done') { stop(false, false); return; }
    if (!event.repeat && (k === 'g' || k === '?')) {
      stop(true);
      return;
    }
    if (k === 'm' || k === 'c' || /^f\d+$/.test(k)) return;
    if (moving() && name === 'in' && (fly === 'w' || fly === 'arrowup')) return;
    if (moving() && name === 'back' && (fly === 's' || fly === 'arrowdown')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function click(event) {
    if (root.contains(event.target) || event.target.closest?.('#btnCc, #btnSound, #qFull, #qShoot, #btnFull, #btnHideHud, #btnShowHud, #btnLeaveCinema, #qPhoto') || name === 'leave') return;
    // The page itself presses a button when it opens a note about the view. That is no answer, and the note waits.
    if (name === 'done' && event.isTrusted !== false) { stop(false, false); return; }
    if (!target || !target.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    // The highlighted control receives its own event, and the lesson travels along.
    travel = journeys[name] ? name : 'star';
    show();
  }

  close.addEventListener('click', () => stop(true));
  go.addEventListener('click', () => { if (name === 'done') stop(false); else { quiet(); advance(0); } });
  alone.addEventListener('click', () => stop(true));
  skip.addEventListener('click', () => {
    if (name === 'leave') byId('btnCloseCase').click();
    else pass();
  });
  return {
    get active() { return !!events; },
    /** At a star and at the end the visitor moves freely, and nothing in the page has to ask the lesson. */
    get loose() { return loose(); },
    /** Behind the photo mode the sky is free, but not while the lesson flies: a flight that somebody stops never arrives. */
    get turning() { return !travel && (photo() || moving() && name === 'look'); },
    turn: record,
    travel(delta) { if (reach[name]) record(delta); },
    acceptsPinch(ratio) {
      if (ratio === 1) return false;
      if (photo()) return !travel;
      if (!moving() || !reach[name]) return false;
      // Reversing the gesture can fly back without lifting either finger.
      const right = ratio < 1 === (name === 'in');
      if (!right && !input.matches && performance.now() - shownAt > 2500) task.textContent = 'That is the other direction. Turn the wheel or slide the other way.';
      return right;
    },
    /** The guide reports each view that has come to rest. False: the visitor has gone somewhere the lesson does not reach. */
    arrive(level, mode = 'free') {
      if (mode === 'case') {
        if (name === 'star') advance(index + 1);
        return name === 'leave';
      }
      if (mode !== 'free') return false;
      if (!level) return true;
      if (name === 'leave') advance(index + 1);
      else if (travel === 'start') { if (level === 'discover') { travel = null; show(); } }
      else if (travel === 'star') { travel = null; show(); }
      else if (travel && level === journeys[travel][1]) next();
      return true;
    },
    stop,
    /** hello: whoever comes from the film is asked first. */
    start(returnHome = false, hello = false) {
      if (events) return;
      quiet(hello);
      release(false);
      events = new AbortController();
      const { signal } = events;
      index = hello ? -1 : 0;
      keyboard = rests = false;
      travel = returnHome ? 'start' : null;
      if (!progress.childElementCount) {
        progress.replaceChildren(...steps.map(() => document.createElement('i')));
      }
      root.hidden = false;
      restoreSound = useMasterSwitch();
      document.body.classList.remove('free-idle', 'q-idle');
      show();
      if (!events) return;
      root.focus({ preventScroll: true });
      window.addEventListener('keydown', key, { capture: true, signal });
      window.addEventListener('click', click, { capture: true, signal });
      input.addEventListener('change', () => { paint(); reflow(); }, { signal });
      signal.addEventListener('abort', keyLetters().onChange(() => { if (!root.matches?.('.hushed')) paint(); }), { once: true });
      layout = new ResizeObserver(reflow);
      for (const el of [root, card, byId('qRow'), ...panels]) if (el) layout.observe(el);
      const alone = new MutationObserver(() => { if (photo()) hidden = true; else if (hidden) { hidden = false; shownAt = performance.now(); reflow(); } });
      let hidden = photo();
      alone.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      signal.addEventListener('abort', () => alone.disconnect(), { once: true });
    }
  };
}
