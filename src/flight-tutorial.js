// The first three steps use motion accepted by the flight controller.
// A page scroll, a key press without travel or a drifting camera cannot pass.
const steps = ['look', 'in', 'out', 'web', 'discover', 'star'];

export function movementGoal(name) {
  let x = 0, y = 0;
  return (turn, pitch = 0) => {
    if (!Number.isFinite(turn) || !Number.isFinite(pitch)) return 0;
    if (name === 'look') {
      x += turn;
      y += pitch;
      return Math.min(1, Math.hypot(x, y) / .12);
    }
    const sign = name === 'in' ? 1 : name === 'out' ? -1 : 0;
    x = Math.max(0, x + turn * sign);
    return Math.min(1, x / .075);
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
      : 'Hold W to fly forwards.'];
    case 'out': return ['Fly back', touch
      ? 'Bring two fingers together to fly backwards.'
      : 'Hold S to fly backwards.'];
    case 'web': return ['Change scale', select + ' Cosmic Web to see galaxies beyond our own.'];
    case 'discover': return ['Find our galaxy', select + ' Milky Way to return to the stars in the study.'];
    case 'star': return list
      ? ['Choose a star', select + ' Stars to open the study and choose a light curve.']
      : ['Visit a star', select + ' the gold ring to see how this star dimmed.'];
  }
}

// Keep the panel centred unless it would cover a real target. In that case
// take the shortest shift that leaves a clear finger width around the target.
export function centreOffset(width, height, card, target, clearTop = 10) {
  const x = (width - card.width) / 2;
  const y = (height - card.height) / 2;
  const gap = 22;
  const min = Math.ceil(clearTop - y), max = Math.floor(y - 10);
  const middle = Math.max(0, min);
  if (!target || target.right + gap < x || target.left - gap > width - x ||
      target.bottom + gap < y + middle || target.top - gap > height - y + middle) return middle;

  // Keep the sound and caption controls clear. A pin that will not fit
  // below the toolbar may still leave room for the card underneath it.
  const up = Math.max(min, Math.floor(target.top - gap - card.height - y));
  const down = Math.min(max, Math.ceil(target.bottom + gap - y));
  const above = y + up + card.height <= target.top - 6;
  const below = y + down >= target.bottom + 6 && down >= min;
  if (above && (!below || Math.abs(up) <= Math.abs(down))) return up;
  return below ? down : null;
}

const glyphs = {
  look: '<rect x="17" y="9" width="14" height="24" rx="7"/><path d="M24 13v5M3 23h10M7 19l-4 4 4 4m34-8 4 4-4 4m-6-4h10"/>',
  swipe: '<circle cx="24" cy="24" r="6"/><path d="M3 24h10M7 20l-4 4 4 4m34-8 4 4-4 4m-6-4h10"/>',
  spread: '<circle cx="18" cy="30" r="4"/><circle cx="30" cy="18" r="4"/><path d="M35 13l7-7m-7 0h7v7M13 35l-7 7m7 0H6v-7"/>',
  pinch: '<circle cx="11" cy="37" r="4"/><circle cx="37" cy="11" r="4"/><path d="M32 16l-7 7m7 0h-7v-7M16 32l7-7m-7 0h7v7"/>',
  web: '<g fill="currentColor"><circle cx="9" cy="29" r="2"/><circle cx="25" cy="9" r="2"/><circle cx="39" cy="20" r="2"/><circle cx="27" cy="37" r="2"/><circle cx="21" cy="24" r="2"/></g><path d="M9 29l12-5 4-15 14 11-12 17-6-13 18-4"/>',
  discover: '<g transform="rotate(-32 24 24)"><ellipse cx="24" cy="24" rx="20" ry="10"/><ellipse cx="24" cy="24" rx="11" ry="5"/><circle cx="24" cy="24" r="2" fill="currentColor"/></g>',
  star: '<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="5" fill="currentColor"/><path d="M24 4v5m0 30v5"/>'
};

function icon(name, touch) {
  if (!touch && (name === 'in' || name === 'out')) return '<kbd>' + (name === 'in' ? 'W' : 'S') + '</kbd>';
  const id = touch ? ({ look: 'swipe', in: 'spread', out: 'pinch' }[name] || name) : name;
  return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    glyphs[id] + '</svg>';
}

export function createFlightTutorial({ input, release, quiet, finish }) {
  const byId = id => document.getElementById(id);
  const app = byId('app');
  const root = byId('flightTutorial');
  const card = byId('flightCard');
  const spot = byId('flightSpot');
  const title = byId('flightTitle');
  const task = byId('flightInstruction');
  const close = byId('endFlight');
  const skip = byId('skipFlightStep');
  const sound = byId('btnSound');
  const captions = byId('btnCc');
  // A direct master switch leaves the central task clear, even on a phone.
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
  let index, name, waiting, target, goal, lastTick, events, frame, layout, pins;
  let previousDescription, keyboard;
  const moving = () => index < 3 && !waiting;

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
  }

  function paint() {
    const [heading, text] = waiting
      ? waiting === 'web' ? ['Leaving the Milky Way', 'Watch our galaxy shrink to a point of light.']
        : ['Returning home', 'Gold rings mark stars in the study.']
      : flightPrompt(name, input.matches, target === byId('btnExploreStars'));
    title.textContent = heading;
    task.textContent = text;
    byId('flightIcon').innerHTML = icon(waiting || name, input.matches);
    const count = index + 1 + ' / ' + steps.length;
    byId('flightNumber').textContent = count;
    status.textContent = 'First flight. Step ' + (index + 1) + ' of ' + steps.length + '. ' + heading + '. ' + text;
  }

  function locate() {
    frame = 0;
    if (!events) return;
    const width = root.clientWidth, height = root.clientHeight;
    const size = card.getBoundingClientRect();
    const clearTop = Math.ceil(Math.max(sound.getBoundingClientRect().bottom, captions.getBoundingClientRect().bottom)) + 6;
    let next = null;
    if (!waiting && name === 'star') {
      let best = Infinity;
      for (const pin of document.querySelectorAll('#explorePins:not([hidden]) .sky-pin.is-star[aria-controls="caseDrawer"]:not([hidden])')) {
        const box = pin.getBoundingClientRect();
        if (!box.width || box.left < 0 || box.top < clearTop + 5 || box.right > width || box.bottom > height) continue;
        const shift = centreOffset(width, height, size, box, clearTop);
        if (shift === null) continue;
        const score = Math.abs(shift) + (pin.dataset.side === 'dot' ? 18 : 0);
        if (pin === target) { next = pin; break; }
        if (score < best) { best = score; next = pin; }
      }
      next ||= byId('btnExploreStars');
    } else if (!waiting && !moving()) {
      next = document.querySelector('.free-dom-btn[data-domain="' + name + '"]');
    }
    if (next !== target) {
      const wasList = target === byId('btnExploreStars');
      const followFocus = keyboard && target && document.activeElement === target;
      setTarget(next);
      if (followFocus) (target || root).focus({ preventScroll: true });
      if (wasList !== (target === byId('btnExploreStars'))) paint();
    }
    if (target) {
      const r = target.getBoundingClientRect();
      if (!r.width || !r.height) { stop(true); return; }
      const offset = centreOffset(width, height, size, r, clearTop) ??
        Math.ceil(clearTop - (height - size.height) / 2);
      card.style.setProperty('--shift', offset + 'px');
      spot.style.cssText = 'left:' + (r.left - 5) + 'px;top:' + (r.top - 5) +
        'px;width:' + (r.width + 10) + 'px;height:' + (r.height + 10) + 'px';
      spot.classList.toggle('is-ring', target.classList.contains('sky-pin'));
    } else {
      card.style.setProperty('--shift', centreOffset(width, height, size, null, clearTop) + 'px');
      spot.removeAttribute('style');
      spot.classList.remove('is-ring');
    }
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
    skip.hidden = !moving();
    goal = movementGoal(name);
    lastTick = 0;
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
    if (restore) byId('btnFreeGuide').focus({ preventScroll: true });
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
      const items = [target, close, captions, sound, skip.hidden ? null : skip].filter(Boolean);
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
    if ((name === 'in' && (k === 'w' || k === 'arrowup')) ||
        (name === 'out' && (k === 's' || k === 'arrowdown'))) return;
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
    // Let the highlighted button receive its native event. The next step
    // starts when the engine reports a settled view, never on a timeout.
    if (name === 'star') { stop(false, false); return; }
    keyboard = event.detail === 0;
    waiting = name;
    show();
  }

  close.addEventListener('click', () => stop(true));
  skip.addEventListener('click', () => { if (moving()) next(); });
  return {
    get active() { return !!events; },
    get turning() { return moving() && name === 'look'; },
    turn: record,
    travel(delta) { if (name === 'in' || name === 'out') record(delta); },
    acceptsPinch(ratio) {
      // Reversing the gesture can fly back without lifting either finger.
      return name === 'in' && ratio < 1 || name === 'out' && ratio > 1;
    },
    arrive(level) {
      if (waiting && waiting === level) {
        waiting = null;
        if (index === 0) show();
        else next();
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
      document.body.classList.remove('free-idle');
      show();
      if (!events) return;
      root.focus({ preventScroll: true });
      window.addEventListener('keydown', key, { capture: true, signal });
      window.addEventListener('click', click, { capture: true, signal });
      input.addEventListener('change', () => { paint(); reflow(); }, { signal });
      layout = new ResizeObserver(reflow);
      for (const el of [root, card, byId('freeBar'), byId('freeStops')]) layout.observe(el);
    }
  };
}
