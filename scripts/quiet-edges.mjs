// The browser checks press what a visitor sees. In the free flight the buttons of the full bar stand behind three words, one symbol and one list
// (src/free-flight.js), so a check that asks for one of them takes the same way.
const PLACES = { '#chooseStop': '#qFind', '#btnHideHud': '#qShoot', '#btnShowHud': '#qDone', '#btnFull': '#qFull' };
const LISTED = ['#btnCc', '#btnExploreStars', '#btnFreeLabels', '#btnFreeSurvey', '#modeFilm', '#modeMap', '#btnMethods'];

/** Waits until the free flight shows its quiet edges. */
export const inFlight = page => page.waitForFunction(() => document.body.classList.contains('q-free'), null, { timeout: 20000 });

/** act(selector) clicks or taps. The list closes again after a switch. */
export async function press(page, selector, act) {
  if (!await page.evaluate(() => document.body.classList.contains('q-free') && !document.body.classList.contains('cinema-view'))) return act(selector);
  if (PLACES[selector]) return act(PLACES[selector]);
  // The panel about the view opens by itself unless somebody has folded it away.
  if (selector === '#viewInfoBtn') {
    if (!await page.evaluate(() => document.body.classList.contains('q-card'))) await act('#qAsk');
    return page.locator('#viewInfoPanel').waitFor();
  }
  if (!LISTED.includes(selector)) return act(selector);
  await act('#qMore');
  await act(`#qMenu [data-for="${selector.slice(1)}"]`);
  if (await page.locator('#qMenu').isVisible()) await page.keyboard.press('Escape');
}
