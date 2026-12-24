// Controls for the two scales around Sagittarius A*: the close view and the measured orbits of nearby
// stars. The bar holds the choice of view, a clock with a draggable year and live figures for S2.

import { FIRST_YEAR, LAST_YEAR, OBSERVED_UNTIL, S2_PASSAGES } from './galactic-centre-orbits.js';

const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const place = year => (year - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR) * 100;

/** A length in plain words. The unit is the distance from Earth to the Sun. */
export function sunDistances(au) {
  if (au < 9.95) return `${au.toFixed(1)}×`;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(au)) - 1);
  return `${whole.format(Math.round(au / step) * step)}×`;
}

export function centreFigures(state) {
  const orbits = state.view === 'orbits';
  return {
    span: sunDistances(state.span),
    year: orbits ? state.year.toFixed(1) : '',
    speed: orbits ? `${whole.format(Math.round(state.speed / 10) * 10)} km/s` : '',
    distance: orbits ? sunDistances(state.distance) : '',
    ahead: orbits && state.year > OBSERVED_UNTIL
  };
}

const MARKUP = `
  <div class="cv-row">
    <div class="cv-views" role="group" aria-label="Choose a view of Sagittarius A*">
      <button type="button" data-view="close" aria-pressed="true">Black hole</button>
      <button type="button" data-view="orbits" aria-pressed="false">Star orbits</button>
    </div>
    <p class="cv-span"><span>Height of this view</span> <b data-cv="span"></b> <span>Earth to Sun</span></p>
  </div>
  <div class="cv-time" hidden>
    <button type="button" class="cv-play" aria-label="Pause the stars"></button>
    <div class="cv-track">
      <input type="range" min="${FIRST_YEAR}" max="${LAST_YEAR}" step="0.1" aria-label="Year">
      <div class="cv-marks" aria-hidden="true">${S2_PASSAGES.map(year => `<i style="left:${place(year).toFixed(2)}%"></i>`).join('')}<span style="left:${place(S2_PASSAGES[1]).toFixed(2)}%">S2 closest</span></div>
    </div>
    <p class="cv-year"><b data-cv="year"></b><em data-cv="ahead" aria-hidden="true">Forecast</em></p>
  </div>
  <p class="cv-star" hidden><b>S2</b> <span data-cv="speed"></span> <span><span data-cv="distance"></span> Earth to Sun<span class="cv-more"> from the black hole</span></span></p>`;

export function createCentreView(before, { onView, onPause, onYear, onLayout }) {
  const bar = document.createElement('section');
  bar.id = 'centreView';
  bar.hidden = true;
  bar.setAttribute('aria-label', 'Sagittarius A* and its stars');
  bar.innerHTML = MARKUP;
  before.before(bar);
  const find = selector => bar.querySelector(selector);
  const views = [...bar.querySelectorAll('[data-view]')];
  const time = find('.cv-time'), star = find('.cv-star'), play = find('.cv-play'), year = find('input');
  const field = Object.fromEntries([...bar.querySelectorAll('[data-cv]')].map(node => [node.dataset.cv, node]));
  let shown = null, playing = null, held = false;
  // The bar sits in the middle of the space beside the card. A card across the whole width leaves it alone.
  const fit = () => {
    const beside = before.offsetWidth > 0 && before.offsetLeft > innerWidth * 0.34;
    bar.classList.toggle('is-beside', beside);
    bar.style.setProperty('--cv-free', `${beside ? before.offsetLeft : innerWidth}px`);
    // A card across the window keeps clear of the bar above it.
    before.style.setProperty('--cv-bottom', `${beside || bar.hidden ? 0 : Math.ceil(bar.getBoundingClientRect().bottom)}px`);
    onLayout?.();
  };
  const sizes = new ResizeObserver(fit);
  sizes.observe(before);
  sizes.observe(bar);
  addEventListener('resize', fit);
  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };

  bar.addEventListener('click', event => {
    const view = event.target.closest('[data-view]')?.dataset.view;
    // The view that is on already keeps its clock and its place.
    if (view) { if (view !== shown) onView(view); }
    else if (event.target.closest('.cv-play')) onPause();
  });
  // Holding the handle stops the clock only for as long as the hand is on it.
  const hold = on => { held = on; };
  year.addEventListener('pointerdown', () => hold(true));
  // The hand can let go anywhere, also after the handle has left the screen.
  for (const end of ['pointerup', 'pointercancel', 'blur']) addEventListener(end, () => hold(false), true);
  year.addEventListener('change', () => hold(false));
  year.addEventListener('input', () => onYear(+year.value));
  // Space plays and pauses, as in every player.
  year.addEventListener('keydown', event => {
    if (event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) onPause();
  });

  return {
    /** Called for every frame with the state of the stage, or null when another scene is open. */
    sync(state) {
      if (!state) {
        if (!bar.hidden) { bar.hidden = true; shown = null; held = false; fit(); }
        return;
      }
      if (bar.hidden) { bar.hidden = false; fit(); }
      const orbits = state.view === 'orbits';
      if (shown !== state.view) {
        shown = state.view;
        for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === shown));
        time.hidden = star.hidden = !orbits;
      }
      const figures = centreFigures(state);
      text(field.span, figures.span);
      if (!orbits) return;
      if (playing !== state.playing) {
        playing = state.playing;
        play.classList.toggle('is-playing', playing);
        play.setAttribute('aria-label', playing ? 'Pause the stars' : 'Let the stars move');
      }
      if (held) onYear(+year.value);
      else if (Math.abs(+year.value - state.year) > 0.05) year.value = state.year;
      text(field.year, figures.year);
      text(field.speed, figures.speed);
      text(field.distance, figures.distance);
      field.ahead.classList.toggle('is-on', figures.ahead);
      const spoken = figures.ahead ? `${figures.year}, forecast` : figures.year;
      if (year.getAttribute('aria-valuetext') !== spoken) year.setAttribute('aria-valuetext', spoken);
    }
  };
}
