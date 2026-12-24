// "Which stars are these?" at the Milky Way: two choices, and under them how small a part of the Milky Way this is.
// Radio buttons of the browser: arrow keys, screen readers and touch work without extra code, and main.js keeps the
// flight keys away from every input.

const number = n => Math.round(n).toLocaleString('en-GB');
/** Stars of the Milky Way, the lowest of the usual estimates. ESA, "How many stars are there in the Universe?": about 100 thousand million, up to ten times as many. */
export const MILKY_WAY = 1e11;
/** How small a part `count` stars are: one in so many, and never more than so many per cent. Both rounded so that they do not claim too little. */
export function partOf(count, all = MILKY_WAY) {
  const one = Number((all / count).toPrecision(1)), step = 10 ** Math.floor(Math.log10(100 * count / all));
  const cent = Math.ceil(100 * count / all / step) * step;
  return { one: one >= 1e6 ? `${number(one / 1e6)} million` : number(one), cent: cent.toFixed(Math.max(0, -Math.floor(Math.log10(cent) + 1e-9))) };
}
/** Galaxies of the sky surveys shine behind the Milky Way and look like stars. While they are drawn, each line says what they are, and no number of stars claims them. */
const behind = galaxies => galaxies ? ' Faint points far behind: galaxies.' : '';
const share = count => { const { one, cent } = partOf(count); return `The Milky Way has at least 100 billion stars, far too many to show. This is about 1 star in ${one}, less than ${cent} per cent.`; };
const placed = 'The place of a star on the map needs a measured distance, with an error below 20 per cent.';
const source = 'Stars and classes: study catalogue 1.0.1, DOI 10.5281/zenodo.25384688. Stars looked at closely: release 2.0, DOI 10.5281/zenodo.25581101. Places, brightness and colours: Gaia DR4, ESA/Gaia/DPAC, CC BY-NC 3.0 IGO. Number of stars in the Milky Way: ESA. Arms of the Milky Way: Reid et al. 2019';
/** The words for each choice. */
export const STAR_SETS = {
  study: {
    name: 'All checked stars', kind: 'measured', source,
    line: ({ count, galaxies }) => `Only the ${number(count)} stars that this study checked. ${share(count)}` + behind(galaxies),
    short: ({ count, placed, near, galaxies }) => (near ? `All ${number(count)} stars of this study, in the direction where Gaia measured them.`
      : `${number(placed)} of ${number(count)} stars of this study: those with an error in distance below 20 per cent.`) + behind(galaxies),
    more: ({ count, placed: sure }) => `${placed} ${number(sure)} of the ${number(count)} stars have one. The other ${number(count - sure)} appear only in the view from the Sun, in their measured direction. The larger points were looked at closely. Brighter stars look brighter, but the range is pressed together, and dust still dims and reddens them. The band of light behind them is a model of the Milky Way, not a photograph.`
  },
  closer: {
    name: 'Looked at closely', kind: 'measured', source,
    line: ({ count, closer, galaxies }) => `Only the ${number(closer)} stars that were looked at closely, out of ${number(count)} checked ones. Click one to visit it.` + behind(galaxies),
    short: ({ closer, galaxies }) => `Only stars of this study that were looked at closely, ${number(closer)} in all.` + behind(galaxies),
    more: () => `${placed} The others appear only in the view from the Sun. The band of light behind the stars is a model of the Milky Way, not a photograph.`
  }
};

const only = ({ label, count }, closer) => `Only the kind “${label}”: ${number(count)} of the ${number(closer)} stars that were looked at closely.`;const unplaced = ({ unplaced: n }) => !n ? '' : n === 1 ? ' One of them has no sure distance and appears only in the view from the Sun.' : ` ${number(n)} of them have no sure distance and appear only in the view from the Sun.`;

/** The one line beside real stars where the switch itself would be in the way. */
export const shortLine = state => state.kind ? only(state.kind, state.closer) + behind(state.galaxies) : STAR_SETS[state.choice]?.short(state) ?? '';

/** choose(id) asks for a set. fromSun() flies to the view from the Sun.
 * show({ visible, short, choice, status, count, placed, closer, near, galaxies, kind }) follows the scene. short: only one line with number and rule.
 * kind: { label, count, note, unplaced } while the visitor sees one kind of star alone. The words then speak of that kind, and the way back takes the place of the two choices.
 * galaxies: galaxies of the sky surveys are in the picture. */
export function createStarSetSwitch(host, choose, { fromSun } = {}) {
  const box = document.createElement('fieldset');
  box.innerHTML = `<legend>Which stars are these?</legend><div class="ss-row">${Object.entries(STAR_SETS).map(([id, s]) =>
    `<label><input type="radio" name="starSet" value="${id}"><span>${s.name}</span></label>`).join('')}</div>
    <p class="ss-line" aria-live="polite"></p><details><summary>How were they chosen?</summary><p></p><small></small></details>`;
  // The one line that stays beside real stars where the switch itself would be in the way.
  const short = document.createElement('p');
  short.className = 'ss-short';
  host.append(box, short);
  const line = box.querySelector('.ss-line'), more = box.querySelector('details p'), source = box.querySelector('small');
  box.addEventListener('change', e => { if (e.target.name === 'starSet') choose(e.target.value); });
  box.addEventListener('click', e => { const act = e.target.closest('.ss-act')?.dataset.act; if (act === 'again') choose(box.querySelector('input:checked').value); if (act === 'all') choose('study'); if (act === 'sun') fromSun?.();
    // After a click or a tap the keys fly the camera again. A choice made with the keyboard keeps the focus, and the arrow keys with it.
    if (e.detail) e.target.closest('input, summary, button')?.blur(); });
  let shown = '';
  /** For Escape: closes the open explanation. Returns whether there was one to close. */
  function close() {
    const open = box.querySelector('details');
    if (!open.open || !box.checkVisibility()) return false;
    open.open = false;
    return true;
  }
  function show({ visible, short: brief, choice, status, count, placed, closer, near, galaxies, kind = null }) {
    host.hidden = !visible;
    host.classList.toggle('is-short', !!brief);
    const key = [choice, status, count, placed, closer, near, galaxies, kind?.label].join();
    if (key === shown) return;
    shown = key;
    const set = STAR_SETS[choice];
    box.querySelector('.ss-row').hidden = !!kind;
    for (const input of box.querySelectorAll('input')) input.checked = input.value === choice;
    const facts = { count, placed, closer, near, galaxies };
    short.textContent = status === 'ready' ? shortLine({ choice, ...facts, kind }) : '';
    more.textContent = status === 'ready' ? set.more(facts) : ''; source.textContent = set.source;
    line.textContent = status === 'failed' ? 'The stars of this study could not be loaded. The Milky Way behind them is a model. '
      : status === 'ready' ? kind ? `${only(kind, closer)} ${kind.note}` + (near ? '' : unplaced(kind)) + behind(galaxies) : set.line(facts) : 'Loading real stars.';
    const act = (id, text) => line.insertAdjacentHTML('beforeend', ` <button type="button" class="ss-act" data-act="${id}">${text}</button>`);
    if (status === 'failed') act('again', 'Try again');
    // The number that the click really shows: the choice stays as it is.
    if (status === 'ready' && kind) act('all', 'Show all stars');
    if (status === 'ready' && !near && fromSun) act('sun', `See all ${number(kind ? kind.count : choice === 'closer' ? closer : count)} from the Sun`);
  }
  return { show, close };
}
