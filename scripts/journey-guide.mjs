// Begin with a fresh browser context. Move the real Story playhead to the end, then leave the final camera movement and the change of mode
// alone. One first flight offers itself there, once. After it the free flight stays quiet, and the guide opens only when somebody asks for it.
import assert from 'node:assert/strict';
import { inFlight, press } from './quiet-edges.mjs';

export async function guideJourney(page, shot) {
  const $ = selector => page.locator(selector);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const use = selector => press(page, selector, css => $(css).first()[touch ? 'tap' : 'click']({ timeout: 8500 }));
  const wait = async (fn, value, timeout = 25000) => (await page.waitForFunction(fn, value, { timeout })).dispose();
  const key = value => page.keyboard.press(value);
  const place = () => page.evaluate(() => window.__GAIA_DOKU__.engine.freePos.toArray());
  const aim = () => page.evaluate(() => window.__GAIA_DOKU__.engine.camera.quaternion.toArray());
  const quiet = async when => {
    for (const id of ['#flightTutorial', '#exploreHint', '#exploreIntro', '#freeBar']) assert.equal(await $(id).isVisible(), false, id + ' ' + when);
  };
  await wait(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'), null, 90000);
  if (await $('#btnGateSound').getAttribute('aria-pressed') === 'true') await use('#btnGateSound');
  await use('#btnStartStory');
  await wait(() => {
    const { engine } = window.__GAIA_DOKU__;
    return engine.mode === 'film' && !engine.paused && !document.getElementById('seek').disabled;
  }, null, 65000);
  assert.equal(await $('#qTools').isVisible(), false, 'The film keeps its own controls');
  await $('#seek').press('End');
  await wait(() => window.__GAIA_DOKU__.engine.mode === 'free');
  await inFlight(page);

  // Whoever has just seen the film is asked once whether to fly along. The answer no is final.
  const step = name => wait(name => {
    const card = document.getElementById('flightTutorial');
    return !card.hidden && card.dataset.step === name && !card.matches('.settled, .travelling');
  }, name);
  await step('hello');
  await wait(() => !document.body.classList.contains('q-idle'));
  await shot?.('guide-card');
  await use('#flightAlone');
  await $('#flightTutorial').waitFor({ state: 'hidden' });

  // The menu brings the lesson back. Each movement is there until it has been done, and then the lesson can end.
  await use('#qMore');
  await use('#qMenu button:has-text("How to fly")');
  await step('look');
  await shot?.('guide-look');
  const { width, height } = page.viewportSize(), x = Math.round(width / 2), y = Math.round(height * .3), first = await aim();
  const client = touch ? await page.context().newCDPSession(page) : null;
  const gesture = async steps => {
    for (const [i, points] of steps.entries()) await client.send('Input.dispatchTouchEvent',
      { type: i ? 'touchMove' : 'touchStart', touchPoints: points.map((px, id) => ({ id, x: px, y, radiusX: 2, radiusY: 2 })) });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  if (touch) await gesture([[x - 60], [x - 30], [x], [x + 30], [x + 60]]);
  else {
    await page.mouse.move(x - 60, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 6 });
    await page.mouse.up();
  }
  await step('in');
  assert.notDeepEqual(await aim(), first, 'A drag looks around');
  const here = await place();
  if (touch) await gesture([48, 51, 56, 61, 70].map(gap => [x - gap, x + gap]));
  else for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120);
  await wait(from => Math.hypot(...window.__GAIA_DOKU__.engine.freePos.toArray().map((v, i) => v - from[i])) > .001, here);
  await use('#endFlight');
  await $('#flightTutorial').waitFor({ state: 'hidden' });
  await quiet('after the lesson');
  await client?.detach();

  // The guide on request. Browsing it leaves the camera alone.
  await wait(() => !window.__GAIA_DOKU__.engine.inFlight);
  await key('g');
  await $('#exploreIntro').waitFor();
  assert.ok(await $('#eiTitle').innerText());
  await key('h');
  assert.equal(await $('#exploreIntro').evaluate(el => el.hidden), true, 'A hidden guide must not consume Escape');
  await key('h');
  await key('g');
  await use('#btnEiRoutes');
  assert.equal(await $('#eiTitle').innerText(), 'Where next?');
  await use('#eiBody [data-guide-action="nebulae"]');
  await $('#destinations[open]').waitFor();
  assert.equal(await $('#destTitle').innerText(), 'Nebulae');
  await use('#closeDestinations');
  await key('g');
  await use('#btnEiRoutes');
  await use('#eiBody [data-guide-action="view:M31"]');
  await wait(() => window.__GAIA_DOKU__.engine.freeStopKey === 'view:M31' && !window.__GAIA_DOKU__.engine.inFlight);
  await quiet('at Andromeda');

  // From planet to moon by the row, and on to the list of stars. From Saturn the flight leads to the Milky Way first.
  await use('#qDepth [data-key="solar"]');
  await wait(() => window.__GAIA_DOKU__.engine.freeDomain === 'solar' && !window.__GAIA_DOKU__.engine.inFlight);
  await use('#qRow [data-key="saturn"]');
  await wait(() => window.__GAIA_DOKU__.engine.solarFocusKey === 'saturn' && !window.__GAIA_DOKU__.engine.inFlight);
  await quiet('at Saturn');
  // Close to a planet the picture belongs to it and the button is away. The key B still opens the list.
  if (await $('#btnStars').isVisible()) await use('#btnStars'); else await key('b');
  await wait(() => window.__GAIA_DOKU__.engine.freeStopKey === 'discover' && !window.__GAIA_DOKU__.engine.inFlight);
  assert.equal(await $('#mapDock').isVisible(), true, 'The list stays open through the flight');
  assert.equal(await $('#exploreHint').isVisible(), false, 'No tip without being asked');
  await key('g');
  assert.ok((await $('#eiTitle').innerText()).trim(), 'G opens the guide beside the list');
  await key('Escape');
  assert.equal(await $('#exploreIntro').isVisible(), false);
  await use('#btnCollapseDock');
  assert.equal(await $('#mapDock').isVisible(), false);
  return { touch };
}
