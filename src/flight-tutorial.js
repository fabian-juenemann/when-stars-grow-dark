// The first three steps use motion accepted by the flight controller. Four steps are enough for somebody who has just seen the film.
// A page scroll, a key press without travel or a drifting camera cannot pass.
const steps = ['look', 'in', 'back', 'star'], motions = 3;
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

export function flightPrompt(name, touch, list = false) {
  const select = touch ? 'Tap' : 'Click';
  switch (name) {
    case 'look': return ['Look around', touch
      ? 'Drag the sky with one finger to turn.'
      : 'Click and drag the sky to turn your view.'];
    case 'in': return ['Fly closer', touch
      ? 'Spread two fingers on the sky to fly forwards.'
      : 'Hold W or scroll forwards to fly where you look.'];
    case 'back': return ['Fly back', touch
      ? 'Pinch two fingers together to fly backwards.'
      : 'Hold S or scroll backwards to fly back out.'];
    case 'star': return list
      ? ['Choose a star', select + ' Dimming stars to see which stars you can visit.']
      : ['Visit a star', select + ' the bright ring to see how this star dimmed.'];
  }
}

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
// of the card and stops short of the ring. Null if both already touch.
export function leadLine(card, target, round = false) {
  const near = (value, low, high) => Math.max(low, Math.min(high, value));
  const leave = (box, x, y, dx, dy) => Math.min(
    dx ? ((dx > 0 ? box.right : box.left) - x) / dx : Infinity,
    dy ? ((dy > 0 ? box.bottom : box.top) - y) / dy : Infinity);
  const cx = (target.left + target.right) / 2, cy = (target.top + target.bottom) / 2;
  const x = near(cx, card.left + 18, card.right - 18), y = near(cy, card.top + 18, card.bottom - 18);
  const angle = Math.atan2(cy - y, cx - x), dx = Math.cos(angle), dy = Math.sin(angle);
  const from = leave(card, x, y, dx, dy);
  const rim = round ? (target.right - target.left) / 2 : leave(target, cx, cy, -dx, -dy);
  const length = Math.hypot(cx - x, cy - y) - rim - 8 - from;
  return length < 6 ? null : { left: x + dx * from, top: y + dy * from, length, angle };
}

const glyphs = {
  look: '<rect x="17" y="9" width="14" height="24" rx="7"/><path d="M24 13v5M3 23h10M7 19l-4 4 4 4m34-8 4 4-4 4m-6-4h10"/>',
  swipe: '<circle cx="24" cy="24" r="6"/><path d="M3 24h10M7 20l-4 4 4 4m34-8 4 4-4 4m-6-4h10"/>',
  pinch: '<circle cx="12" cy="36" r="4"/><circle cx="36" cy="12" r="4"/><path d="M42 6L27 21m0-7v7h7M6 42l15-15m-7 0h7v7"/>',
  spread: '<circle cx="18" cy="30" r="4"/><circle cx="30" cy="18" r="4"/><path d="M35 13l7-7m-7 0h7v7M13 35l-7 7m7 0H6v-7"/>',
  discover: '<g transform="rotate(-32 24 24)"><ellipse cx="24" cy="24" rx="20" ry="10"/><ellipse cx="24" cy="24" rx="11" ry="5"/><circle cx="24" cy="24" r="2" fill="currentColor"/></g>',
  star: '<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="5" fill="currentColor"/><path d="M24 4v5m0 30v5"/>'
};

function icon(name, touch) {
  if (!touch && reach[name]) return '<kbd>' + (name === 'in' ? 'W' : 'S') + '</kbd>';
  const id = touch ? ({ look: 'swipe', in: 'spread', back: 'pinch' }[name] || name) : name;
  return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    glyphs[id] + '</svg>';
}

export function createFlightTutorial({ input, release, quiet, finish }) {
  const byId = id => document.getElementById(id);
  const app = byId('app');
  const root = byId('flightTutorial');
  const card = byId('flightCard');
  const spot = byId('flightSpot');
  const lead = byId('flightLead');
  const title = byId('flightTitle');
  const task = byId('flightInstruction');
  const close = byId('endFlight');
  const skip = byId('skipFlightStep');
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
  const panels = ['solarCard', 'nebulaCard', 'surveyLegend', 'qTools', 'qDepth', 'viewInfoPanel'].map(byId).filter(Boolean);
  let index, name, waiting, target, goal, lastTick, events, frame, layout, pins, corner;
  let previousDescription, keyboard;
  const moving = () => index < motions && !waiting;
  const starList = () => document.querySelector('#qRow [data-key="stars"]');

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
    app.classList.toggle('practise-star', !!target?.classList.contains('sky-pin'));
  }

  function paint() {
    const [heading, text] = waiting
      ? ['Returning home', 'Gold rings mark stars in the study.']
      : flightPrompt(name, input.matches, !!target && target === starList());
    title.textContent = heading;
    task.textContent = text;
    byId('flightIcon').innerHTML = icon(waiting || name, input.matches);
    // The sky shows the gesture itself until the first movement arrives.
    byId('flightGesture').className = !moving() ? ''
      : name === 'look' ? 'swipe' : !input.matches ? '' : name === 'in' ? 'spread' : 'pinch';
    const count = index + 1 + ' / ' + steps.length;
    byId('flightNumber').textContent = count;
    status.textContent = 'First flight. Step ' + (index + 1) + ' of ' + steps.length + '. ' + heading + '. ' + text;
  }

  function locate() {
    frame = 0;
    if (!events) return;
    const width = root.clientWidth, height = root.clientHeight;
    const inset = getComputedStyle(root);
    const head = Math.ceil(document.querySelector('.topbar').getBoundingClientRect().bottom);
    const seen = el => { const r = el?.getBoundingClientRect(); return r?.width && r.height ? r : null; };
    const room = {
      width, height, corner, head,
      card: card.getBoundingClientRect(),
      side: parseFloat(inset.paddingLeft) || 0,
      gap: parseFloat(inset.paddingBottom) || 0,
      dock: seen(byId('qRow')),
      avoid: panels.map(seen).filter(Boolean)
    };
    let next = null;
    if (!waiting && name === 'star') {
      let best = Infinity;
      for (const pin of document.querySelectorAll('#explorePins:not([hidden]) .sky-pin.is-star[aria-controls="caseDrawer"]:not([hidden])')) {
        const box = pin.getBoundingClientRect();
        if (!box.width || box.left < 0 || box.top < head || box.right > width || box.bottom > height) continue;
        // Prefer a ring that leaves the card where it is, then one with a name.
        const fit = placeCard({ ...room, target: box });
        if (!fit) continue;
        const score = corners.indexOf(fit.corner) * 2 + (pin.dataset.side === 'dot' ? 1 : 0);
        if (pin === target) { next = pin; break; }
        if (score < best) { best = score; next = pin; }
      }
      next ||= starList();
      if (!next) { stop(true); return; }
    }
    if (next !== target) {
      const wasList = !!target && target === starList();
      const followFocus = keyboard && target && document.activeElement === target;
      setTarget(next);
      if (followFocus) (target || root).focus({ preventScroll: true });
      if (wasList !== (!!target && target === starList())) paint();
    }
    const box = target?.getBoundingClientRect();
    if (box && (!box.width || !box.height)) { stop(true); return; }
    const place = placeCard({ ...room, target: box }) || placeCard(room);
    corner = place.corner;
    card.style.left = place.left + 'px';
    card.style.top = place.top + 'px';
    // On a narrow screen the card reaches across the middle, so the fingertips move above it.
    const under = place.left < width / 2 && place.left + room.card.width > width / 2;
    byId('flightGesture').style.top = under ? Math.min(height * 0.62, place.top - 92) + 'px' : '';
    if (box) {
      spot.style.cssText = 'left:' + (box.left - 5) + 'px;top:' + (box.top - 5) +
        'px;width:' + (box.width + 10) + 'px;height:' + (box.height + 10) + 'px';
    } else spot.removeAttribute('style');
    const ring = !!target?.classList.contains('sky-pin');
    spot.classList.toggle('is-ring', ring);
    const line = box && leadLine({ left: place.left, top: place.top,
      right: place.left + room.card.width, bottom: place.top + room.card.height }, box, ring);
    if (line) {
      lead.style.cssText = 'left:' + line.left.toFixed(1) + 'px;top:' + line.top.toFixed(1) +
        'px;width:' + line.length.toFixed(1) + 'px;rotate:' + line.angle.toFixed(4) + 'rad';
    } else lead.removeAttribute('style');
  }

  function reflow() {
    if (!frame) frame = requestAnimationFrame(locate);
  }
  function show() {
    name = steps[index];
    root.dataset.step = name;
    root.classList.toggle('travelling', !!waiting);
    app.classList.toggle('practise-sky', moving());
    root.classList.toggle('sky', moving() || !!waiting);
    root.classList.remove('begun');
    skip.hidden = !moving();
    goal = movementGoal(name);
    lastTick = 0;
    corner = null;
    Array.from(progress.children).forEach((part, i) => {
      part.className = i === index ? 'current' : '';
      part.style.setProperty('--fraction', i < index || (waiting && index && i === index) ? 1 : 0);
    });
    setTarget(null);
    paint();
    locate();
    if (keyboard && !moving()) (target || root).focus({ preventScroll: true });
    if (name === 'star') {
      pins = new MutationObserver(reflow);
      pins.observe(byId('explorePins'), { subtree: true, childList: true, attributes: true,
        attributeFilter: ['hidden', 'style', 'data-side'] });
    }
  }

  function next() {
    release(false);
    index++;
    show();
  }
  function record(a, b) {
    if (!moving()) return;
    const tick = Math.floor(goal(a, b) * 24);
    if (tick >= 24) { next(); return; }
    if (tick === lastTick) return;
    lastTick = tick;
    root.classList.add('begun');
    progress.children[index].style.setProperty('--fraction', tick / 24);
  }

  function stop(cancelled, restore = true) {
    if (!events) return;
    events.abort();
    events = null;
    layout?.disconnect();
    pins?.disconnect();
    pins = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    setTarget(null);
    restoreSound();
    app.classList.remove('practising', 'practise-sky');
    root.hidden = true;
    status.textContent = '';
    release(cancelled && !!waiting);
    finish(cancelled);
    if (restore) byId('qMore')?.focus({ preventScroll: true });
  }

  function key(event) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const k = event.key.toLowerCase();
    if (k === 'escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      stop(true);
      return;
    }
    if (k === 'tab') {
      keyboard = true;
      const items = [target, close, captions, sound, skip.hidden ? null : skip].filter(item => item && item.checkVisibility?.() !== false);
      const n = items.indexOf(document.activeElement);
      const next = n === -1 ? (event.shiftKey ? items.length - 1 : 0)
        : (n + (event.shiftKey ? -1 : 1) + items.length) % items.length;
      event.preventDefault();
      items[next].focus({ preventScroll: true });
      return;
    }
    if ((k === ' ' || k === 'enter') &&
        [close, skip, target, captions, sound].includes(event.target)) {
      keyboard = true;
      return;
    }
    if (!event.repeat && (k === 'g' || k === 'h' || k === '?' || k === 'f')) {
      stop(true);
      return;
    }
    if (k === 'm' || k === 'c' || /^f\d+$/.test(k)) return;
    if (name === 'in' && (k === 'w' || k === 'arrowup')) return;
    if (name === 'back' && (k === 's' || k === 'arrowdown')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function click(event) {
    if (root.contains(event.target) || event.target.closest?.('#btnCc, #btnSound')) return;
    if (!target || !target.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    // Let the highlighted star receive its native event.
    stop(false, false);
  }

  close.addEventListener('click', () => stop(true));
  skip.addEventListener('click', () => { if (moving()) next(); });
  return {
    get active() { return !!events; },
    get turning() { return moving() && name === 'look'; },
    turn: record,
    travel(delta) { if (reach[name]) record(delta); },
    acceptsPinch(ratio) {
      // Reversing the gesture can fly back without lifting either finger.
      return (name === 'in' && ratio < 1) || (name === 'back' && ratio > 1);
    },
    arrive(level) {
      if (waiting && waiting === level) {
        waiting = null;
        show();
      }
    },
    stop,
    start(returnHome = false) {
      if (events) return;
      quiet();
      release(false);
      events = new AbortController();
      const { signal } = events;
      index = 0;
      keyboard = false;
      waiting = returnHome ? 'discover' : null;
      if (!progress.childElementCount) {
        progress.replaceChildren(...steps.map(() => document.createElement('i')));
      }
      root.hidden = false;
      restoreSound = useMasterSwitch();
      app.classList.add('practising');
      document.body.classList.remove('free-idle', 'q-idle');
      show();
      if (!events) return;
      root.focus({ preventScroll: true });
      window.addEventListener('keydown', key, { capture: true, signal });
      window.addEventListener('click', click, { capture: true, signal });
      input.addEventListener('change', () => { paint(); reflow(); }, { signal });
      layout = new ResizeObserver(reflow);
      for (const el of [root, card, byId('qRow'), ...panels]) if (el) layout.observe(el);
    }
  };
}
