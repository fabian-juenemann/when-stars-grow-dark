// Fullscreen is opt-in. Some browsers expose only video fullscreen or refuse
// the request. Cinema view keeps the documentary interactive within the tab.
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
  let fallback = standalone || !request;
  let pending = false;
  let checkTimer;
  let priorFocus;

  function sync() {
    const full = isFull();
    if (full) cinema = false;
    const native = full || !fallback;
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
    label.textContent = native ? (full ? 'Fullscreen: On' : 'Fullscreen') : (cinema ? 'Cinema: On' : 'Cinema');
    gate.querySelector('kbd').hidden = !native || full;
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
      fallback = true;
      setCinema(true);
    } else sync();
  }

  async function toggle() {
    if (pending) return;
    if (isFull()) {
      try { await leave.call(document); } catch { /* The browser still owns fullscreen. */ }
      sync();
    } else if (fallback) {
      setCinema(!cinema);
    } else {
      pending = true;
      try {
        // The call must happen inside the original click, before any await.
        const result = request.call(root);
        if (result?.then) { await result; settle(); }
        else if (pending) checkTimer = setTimeout(settle, 1200);
      } catch { settle(); }
    }
  }

  for (const button of [gate, controls, small]) button.addEventListener('click', toggle);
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
    leaveCinema() {
      if (!cinema) return false;
      setCinema(false);
      return true;
    }
  };
}
