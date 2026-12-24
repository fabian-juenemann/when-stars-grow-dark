// A start fills the screen unless the visitor chose otherwise. Some browsers expose only video fullscreen or refuse
// the request. Cinema view keeps the documentary interactive within the tab, and only on request.
export function bindDisplayMode() {
  const root = document.documentElement;
  const gate = document.getElementById('btnGateFull');
  const controls = document.getElementById('btnFull');
  const small = document.getElementById('btnSmallFull');
  const restore = document.getElementById('btnLeaveCinema');
  const hint = document.getElementById('gateViewHint');
  const label = gate.querySelector('span');
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const standard = document.fullscreenEnabled !== false &&
    typeof root.requestFullscreen === 'function' && typeof document.exitFullscreen === 'function';
  const prefixed = document.webkitFullscreenEnabled !== false &&
    typeof root.webkitRequestFullscreen === 'function' && typeof document.webkitExitFullscreen === 'function';
  const request = standard ? root.requestFullscreen : prefixed ? root.webkitRequestFullscreen : null;
  const leave = standard ? document.exitFullscreen : document.webkitExitFullscreen;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  let cinema = false;
  const fallback = standalone || !request;
  let pending = false;
  // The choice for the start. It counts until the first start, after that the buttons show what is on screen.
  let wanted = !fallback, atStart = true, asked = true;
  let checkTimer;
  let priorFocus;

  function sync() {
    const full = isFull();
    if (full) cinema = false;
    // A refusal counts for that one click. The next one asks again, or the way back to the whole screen would be lost.
    const native = full || !fallback && !cinema;
    const active = full || cinema;
    const name = native ? 'Fullscreen' : 'Cinema view';
    document.body.classList.toggle('cinema-view', cinema);
    restore.hidden = !cinema;
    for (const button of [gate, controls, small]) {
      button.classList.toggle('is-on', active);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', name);
      button.title = native ? 'Toggle fullscreen (F)' : 'Toggle cinema view (F)';
    }
    const chosen = native && atStart ? full || wanted : active;
    gate.classList.toggle('is-on', chosen);
    gate.setAttribute('aria-pressed', String(chosen));
    gate.title = native ? 'Start in fullscreen. F switches it at any time' : 'Toggle cinema view (F)';
    label.textContent = native ? (chosen ? 'Fullscreen: On' : 'Fullscreen: Off') : (cinema ? 'Cinema: On' : 'Cinema');
    hint.hidden = !cinema;
    if (cinema) {
      hint.textContent = 'Select Controls to leave cinema view.' +
        (!standalone && /iPhone|iPod/.test(navigator.userAgent)
          ? ' To hide browser bars, open in Safari and choose Share > Add to Home Screen.'
          : '');
    }
  }

  function setCinema(active) {
    if (active) priorFocus = document.activeElement;
    cinema = active;
    sync();
    if (!document.body.classList.contains('has-gate')) {
      if (cinema) restore.focus({ preventScroll: true });
      else if (priorFocus?.getClientRects().length) priorFocus.focus({ preventScroll: true });
    }
  }

  function settle() {
    const refused = pending && !isFull();
    pending = false;
    clearTimeout(checkTimer);
    if (refused) {
      wanted = false;
      if (asked) { setCinema(true); return; }
    } else if (!isFull()) wanted = false;
    sync();
  }

  async function enter() {
    pending = true;
    try {
      // The call must happen inside the original click, before any await.
      const result = request.call(root);
      if (result?.then) { await result; settle(); }
      else if (pending) checkTimer = setTimeout(settle, 1200);
    } catch { settle(); }
  }

  async function toggle() {
    if (pending) return;
    asked = true;
    if (isFull()) {
      wanted = false;
      try { await leave.call(document); } catch { /* The browser still owns fullscreen. */ }
      sync();
    } else if (fallback || cinema) {
      setCinema(!cinema);
    } else {
      wanted = true;
      await enter();
    }
  }
  // The button of the start screen shows a choice. Switched off before the start, it has nothing to leave.
  function choose() {
    if (atStart && wanted && !isFull() && !fallback && !pending) { wanted = false; sync(); }
    else void toggle();
  }

  gate.addEventListener('click', choose);
  for (const button of [controls, small]) button.addEventListener('click', toggle);
  for (const type of ['fullscreenchange', 'webkitfullscreenchange', 'fullscreenerror', 'webkitfullscreenerror']) {
    document.addEventListener(type, settle);
  }
  restore.addEventListener('click', () => setCinema(false));
  const view = document.getElementById('view');
  let press = null;
  let dragged = false;
  view.addEventListener('pointerdown', event => {
    if (!event.isPrimary) { dragged = true; return; }
    press = event;
    dragged = false;
  });
  const track = event => {
    if (!press || event.pointerId !== press.pointerId) return;
    if (Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) > 6) dragged = true;
    if (event.type !== 'pointermove') press = null;
  };
  view.addEventListener('pointermove', track);
  view.addEventListener('pointerup', track);
  view.addEventListener('pointercancel', () => { press = null; dragged = true; });
  view.addEventListener('click', event => {
    if (dragged && event.detail) return;
    if (cinema && !document.body.matches('.in-free, .in-case, .in-map')) setCinema(false);
  });
  sync();
  return {
    toggle,
    /** Does this browser offer the whole screen? */
    get offered() { return !fallback; },
    /** For the click that begins the opening, or that starts the film or a flight. on: the choice, when the click makes one.
     * last: the start screen closes. A refusal changes nothing in view. */
    start({ on, last = true } = {}) {
      if (typeof on === 'boolean') wanted = on && !fallback;
      const go = wanted && !fallback && !pending && !isFull();
      if (last) atStart = false;
      asked = false;
      if (go) return enter();
      sync();
      return Promise.resolve();
    },
    leaveCinema() {
      if (!cinema) return false;
      setCinema(false);
      return true;
    }
  };
}
