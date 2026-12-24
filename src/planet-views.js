// What is shown on Jupiter, Uranus, Neptune and Venus, how it was made and who made it.
// The panel and the caption of a saved picture read the same record.
const OPAL = 'NASA, ESA, A.A. Simon, M.H. Wong, OPAL, CC BY 4.0';
const AKATSUKI = 'ISAS/JAXA, S. Murakami et al., Akatsuki, CC BY 4.0';

// Venus has three views. Each one names its source and what was changed for the
// display. The evidence line of the card gives the class of the view on screen.
export const VENUS_VIEWS = {
  natural: { caption: 'Venus in natural colour, a third of the ultraviolet contrast', credit: AKATSUKI },
  ultraviolet: { caption: 'Venus in ultraviolet, contrast raised 1.7 times', credit: AKATSUKI },
  radar: { caption: 'Venus by radar, simulated colour and even light', credit: 'NASA/JPL/USGS, Magellan' }
};
// Jupiter has two maps, see jupiter-views.js. The field notes describe how each was made.
export const JUPITER_VIEWS = {
  hubble: {
    caption: 'Jupiter in 2019 by Hubble, colour strengthened',
    credit: 'NASA, ESA, A. Simon, M.H. Wong, CC BY 4.0 · Poles: Solar System Scope, CC BY 4.0'
  },
  cassini: {
    caption: 'Jupiter by Cassini in 2000 with poles by Juno, contrast raised 1.5 times',
    credit: 'NASA/JPL-Caltech/SSI/SwRI/MSSS/ASI/INAF/JIRAM/Björn Jónsson, CC BY 3.0'
  }
};
export const ICE_GIANTS = {
  uranus: { caption: 'Uranus 2026, contrast raised 1.5 times', credit: OPAL },
  neptune: { caption: 'Neptune 2019, contrast raised 2 times', credit: OPAL }
};

// A stand-in is on screen while a map or a model is missing. It measures
// nothing, so the evidence line of the card says Illustration and the details
// explain it with these words. They hold for a request on its way and for one
// that failed.
const STAND_INS = {
  venus: 'The cloud map of Venus has not arrived, so a plain disc in its mean colour stands in. The radar map is separate.',
  uranus: 'The Hubble map of Uranus has not arrived, so a plain disc in its mean colour stands in.',
  neptune: 'The Hubble map of Neptune has not arrived, so a plain disc in its mean colour stands in.',
  mars: 'The map of Mars has not arrived, so a surface without real features stands in.',
  earth: 'The satellite images of Earth have not arrived, so a plain globe stands in.',
  sun: 'The NASA maps of the Sun have not arrived, so a calm disc without its real spots stands in.'
};
export function missingNote(key, name, part = 'map') {
  const plain = part === 'model' ? `The 3D model of ${name} has not arrived, so a simple shape stands in.` : `The map of ${name} has not arrived, so a plain globe stands in.`;
  return `Illustration. ${STAND_INS[key] ?? plain} Each new visit asks for it again.`;
}

// A switch between the views of one body. onView resolves to the view on screen
// or to null if its map is missing. onShow tells the panel that the view may have
// changed, and its evidence line then names the view. The words below the buttons
// are only about a map on its way. Any view but the first ends with the panel.
//   attr     the buttons carry the id of their view in data-attr
//   remote   the one view with a map that loads on request. Its button retries.
//   blocked  whether a view cannot be shown at the moment
function bindViews(bar, { attr, views, remote, loading, failed, blocked = () => false }, { onView, onSound, onShow, say }) {
  const [home] = Object.keys(views), buttons = `[data-${attr}]`;
  let view = home, turn = 0, said = '';
  function sync(note = '', busy = false) {
    for (const b of bar.querySelectorAll(buttons)) {
      const on = b.dataset[attr] === view;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
      b.disabled = blocked(b.dataset[attr]);
    }
    bar.setAttribute('aria-busy', String(busy));
    const tag = bar.querySelector('.sf-tag');
    tag.textContent = note;
    tag.hidden = !note;
    const news = note !== said;
    said = note;
    if (bar.hidden) return;
    onShow?.();
    if (note && news) say?.(note);
  }
  async function pick(id) {
    const mine = ++turn;
    if (id === remote && view !== id) sync(loading, true);
    const shown = await onView?.(id);
    if (mine !== turn) return;
    if (views[shown]) view = shown;
    sync(shown || id !== remote ? '' : failed);
  }
  bar.addEventListener('click', ev => {
    const button = ev.target.closest?.(buttons);
    if (!button || button.disabled) return;
    onSound?.();
    void pick(button.dataset[attr]);
  });
  return {
    // The view on screen. A map that is still loading does not count yet.
    get view() { return view; },
    show() {
      bar.hidden = false;
      // The first map can arrive later. The note about the second one stays until the next choice.
      if (bar.getAttribute('aria-busy') !== 'true') sync(said);
    },
    leave() {
      bar.hidden = true;
      said = '';
      if (view !== home || bar.getAttribute('aria-busy') === 'true') void pick(home);
    }
  };
}
// The cloud map of Venus can be missing. Its radar map does not need it.
export function bindVenusView(bar, { hasClouds, ...panel }) {
  const clouds = () => hasClouds?.('venus') !== false;
  return bindViews(bar, {
    attr: 'venus', views: VENUS_VIEWS, remote: 'radar', loading: 'Loading the radar map.',
    failed: 'The radar map could not be loaded. Select it again to retry.',
    blocked: id => id === 'ultraviolet' && !clouds()
  }, panel);
}
export const bindJupiterView = (bar, panel) => bindViews(bar, {
  attr: 'jupiter', views: JUPITER_VIEWS, remote: 'cassini', loading: 'Loading the map by Cassini and Juno.',
  failed: 'The map by Cassini and Juno could not be loaded. Select it again to retry.'
}, panel);
