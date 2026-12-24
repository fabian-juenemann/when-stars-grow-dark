// The three views of Proxima b on its card. The block stays in place while its words change, so a visitor who uses the
// keyboard keeps the focus on the chosen button.
import { PROXIMA_VIEWS, getProximaView, getShownProximaView, setProximaView, hasProximaClouds, setProximaClouds, proximaClimateState } from './proxima-climate.js';
import { PROXIMA_TEXT, PROXIMA_VIEW_LABEL, PROXIMA_CLOUDS_LABEL, PROXIMA_STATE_TEXT } from './proxima-texts.js';

/** The measured facts of a world with the words of the view on screen. Other worlds stay as they are. */
export function proximaWords(world) {
  if (world?.id !== 'pb') return world;
  const { tagline, note, highlight } = PROXIMA_TEXT[getShownProximaView()];
  return { ...world, tagline, note, highlight };
}

/** Build the block once. onChange(view) runs after a choice. sync() writes the current state into the block and returns its line. */
export function createProximaViews({ document = globalThis.document, onChange } = {}) {
  const make = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
  const root = make('section', 'pb-views'), head = make('div', 'pb-head');
  const title = make('h3', 'pb-title', PROXIMA_VIEW_LABEL);
  title.id = 'proximaViewTitle';
  const clouds = make('button', 'pb-clouds', PROXIMA_CLOUDS_LABEL);
  clouds.type = 'button';
  clouds.dataset.proximaClouds = '';
  clouds.setAttribute('role', 'switch');
  head.append(title, clouds);
  const group = make('div', 'sf-seg pb-seg');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', title.id);
  const buttons = PROXIMA_VIEWS.map(view => {
    const button = make('button', 'pb-btn', PROXIMA_TEXT[view].label);
    button.type = 'button';
    button.dataset.proximaView = view;
    return button;
  });
  group.append(...buttons);
  const state = make('p', 'pb-state');
  const stats = make('div', 'sol-stats');
  root.append(head, group, state, stats);

  function sync() {
    // A button answers at once. The words change when the planet does, so they never describe another picture.
    const view = getProximaView(), words = PROXIMA_TEXT[getShownProximaView()];
    for (const button of buttons) {
      const on = button.dataset.proximaView === view;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    }
    stats.replaceChildren(...words.stats.map(([name, value]) => {
      const stat = make('div', 'sol-stat');
      stat.append(make('small', '', name), make('b', '', value));
      return stat;
    }));
    clouds.hidden = view === 'rock';
    clouds.setAttribute('aria-checked', String(hasProximaClouds()));
    const text = PROXIMA_STATE_TEXT[proximaClimateState()] ?? '';
    state.textContent = text;
    state.hidden = !text;
    return text;
  }
  root.addEventListener('click', event => {
    const button = event.target.closest?.('button');
    if (!button) return;
    if (button === clouds) setProximaClouds(!hasProximaClouds());
    else setProximaView(button.dataset.proximaView);
    sync();
    onChange?.(getProximaView());
  });
  sync();
  return { root, sync };
}
