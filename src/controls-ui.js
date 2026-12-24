// The header keeps the same buttons and shortcuts in both orientations.
// On narrow screens the two less frequent display actions live inside Help.
export function bindControlsUi() {
  const byId = id => document.getElementById(id);
  // The free flight has buttons of its own. The focus goes to the one that is on the screen.
  const seen = (first, other) => first?.getClientRects().length ? first : other;
  const help = byId('helpPopover');
  const helpButton = byId('btnHelp');
  const audio = byId('audioPopover');
  const soundButton = byId('btnSound');
  const screenshot = byId('btnScreenshot');
  const hide = byId('btnHideHud');
  const restore = byId('btnShowHud');
  const guide = byId('exploreIntro');
  const guideButton = byId('btnFreeGuide');
  const guideBody = byId('eiBody');
  const chapters = byId('actNav');
  const narrow = matchMedia('(max-width: 640px)');
  const tools = document.createElement('div');
  tools.className = 'hp-tools';
  help.prepend(tools);

  function arrangeTools() {
    const active = document.activeElement;
    if (narrow.matches) tools.append(screenshot, hide);
    else byId('btnFull').before(screenshot, hide);
    helpButton.setAttribute('aria-label', narrow.matches
      ? 'Help, screenshot and display controls' : 'Controls and glossary');
    helpButton.title = helpButton.getAttribute('aria-label') + ' (?)';
    if (active === hide || active === screenshot) {
      (narrow.matches && help.hidden ? helpButton : active).focus({ preventScroll: true });
    }
  }
  arrangeTools();
  narrow.addEventListener('change', arrangeTools);

  // Use the existing toggles so the open state and aria-expanded stay in sync.
  function bindPanel(button, panel, initial) {
    const wrapper = button.parentElement;
    const close = () => { if (!panel.hidden) button.click(); };
    button.setAttribute('aria-haspopup', 'dialog');
    panel.tabIndex = -1;
    wrapper.addEventListener('focusout', event => {
      if (event.relatedTarget && !wrapper.contains(event.relatedTarget)) close();
    });
    wrapper.addEventListener('keydown', event => {
      if (panel.hidden) return;
      if (event.key === 'Escape' || (panel === help && event.key === '?')) {
        event.preventDefault();
        event.stopPropagation();
        close();
        button.focus({ preventScroll: true });
      } else if (panel.contains(event.target) &&
          [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(event.key)) {
        // Scrolling the glossary or adjusting a slider must not fly the camera.
        event.stopPropagation();
      }
    });
    // Help can also open from the question mark shortcut, without a click.
    new MutationObserver(() => {
      if (panel.hidden || byId('app').inert) return;
      panel.scrollTop = 0;
      initial.focus({ preventScroll: true });
    }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    return close;
  }

  const closeHelp = bindPanel(helpButton, help, help);
  bindPanel(soundButton, audio, byId('apMaster'));
  soundButton.addEventListener('click', closeHelp);
  screenshot.addEventListener('click', () => {
    if (tools.contains(screenshot)) {
      closeHelp();
      helpButton.focus({ preventScroll: true });
    }
  });
  hide.addEventListener('click', () => {
    closeHelp();
    seen(byId('qDone'), restore).focus({ preventScroll: true });
  });
  restore.addEventListener('click', () => {
    seen(byId('qShoot'), narrow.matches ? helpButton : hide).focus({ preventScroll: true });
  });

  // The guide precedes its opener in document order. Give keyboard users a
  // direct route into it and back without changing focus during the rehearsal.
  guide.tabIndex = -1;
  guide.setAttribute('aria-describedby', guideBody.id);
  guideBody.tabIndex = 0;
  guideBody.setAttribute('role', 'region');
  guideBody.setAttribute('aria-labelledby', 'eiTitle');
  guideButton.setAttribute('aria-label', 'Explore guide');
  guideButton.setAttribute('aria-haspopup', 'dialog');
  guideButton.setAttribute('aria-controls', guide.id);
  const syncGuide = () => guideButton.setAttribute('aria-expanded', String(!guide.hidden));
  syncGuide();
  new MutationObserver(syncGuide).observe(guide, { attributes: true, attributeFilter: ['hidden'] });
  guideButton.addEventListener('click', event => {
    if (!guide.hidden && !event.detail) guide.focus({ preventScroll: true });
  });
  guide.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      byId('btnEiClose').click();
    } else if (event.target === guideBody && [' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(event.key) &&
        guideBody.scrollHeight > guideBody.clientHeight) {
      event.stopPropagation();
    }
  });
  guide.addEventListener('click', event => {
    if (!guide.hidden && !event.detail && event.target.hidden) byId('btnEiNext').focus({ preventScroll: true });
  });

  // The HUD centres a chapter when it changes. Rotation can move that same
  // chapter off screen without changing the playhead.
  new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width;
    if (!width || byId('app').inert || chapters.scrollWidth <= width) return;
    const item = chapters.querySelector(':focus-visible') || chapters.querySelector('.is-active');
    if (!item) return;
    const left = item.offsetLeft;
    if (left < chapters.scrollLeft || left + item.offsetWidth > chapters.scrollLeft + width) {
      chapters.scrollLeft = left - (width - item.offsetWidth) / 2;
    }
  }).observe(chapters);
}
