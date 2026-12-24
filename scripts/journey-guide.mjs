// Begin with a fresh browser context. Move the real Story playhead to the end, then leave the final camera movement and the change of mode
// alone. One short lesson offers itself there, once. After it the free flight stays quiet, and the guide opens only when somebody asks for it.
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

  // Whoever has just seen the film gets one card. It leaves at a press and does not come back by itself.
  await $('#flightTutorial').waitFor({ timeout: 25000 });
  assert.equal(await $('#flightTutorial').getAttribute('data-step'), 'look');
  await wait(() => !document.body.classList.contains('q-idle'));
  await shot?.('guide-card');
  await use('#endFlight');
  await $('#flightTutorial').waitFor({ state: 'hidden' });

  // Two lessons, each until it has been done.
  const lesson = pattern => wait(([source]) => {
    const hint = document.getElementById('qHint');
    return !hint.classList.contains('gone') && new RegExp(source, 'i').test(hint.textContent);
  }, [pattern]);
  await use('#qMore');
  await use('#qMenu button:has-text("How to fly")');
  await lesson('drag');
  await quiet('during the first lesson');
  await shot?.('guide-look');
  const { width, height } = page.viewportSize(), x = Math.round(width / 2), y = Math.round(height * .3), first = await aim();
  const client = touch ? await page.context().newCDPSession(page) : null;
  const gesture = async steps => {
    for (const [i, points] of steps.entries()) await client.send('Input.dispatchTouchEvent',
      { type: i ? 'touchMove' : 'touchStart', touchPoints: points.map((px, id) => ({ id, x: px, y, radiusX: 2, radiusY: 2 })) });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  if (touch) await gesture([[x - 45], [x - 20], [x + 10], [x + 45]]);
  else {
    await page.mouse.move(x - 45, y);
    await page.mouse.down();
    await page.mouse.move(x + 45, y, { steps: 6 });
    await page.mouse.up();
  }
  assert.notDeepEqual(await aim(), first, 'A drag looks around');
  await lesson(touch ? 'spread' : 'scroll');
  const here = await place();
  if (touch) await gesture([48, 51, 56, 61, 70].reverse().map(gap => [x - gap, x + gap]));
  else for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 120);
  await wait(from => Math.hypot(...window.__GAIA_DOKU__.engine.freePos.toArray().map((v, i) => v - from[i])) > .001, here);
  await wait(() => document.getElementById('qHint').classList.contains('gone'));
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

  // From planet to moon by the row, and on to the Star Map.
  await use('#qDepth [data-key="solar"]');
  await wait(() => window.__GAIA_DOKU__.engine.freeDomain === 'solar' && !window.__GAIA_DOKU__.engine.inFlight);
  await use('#qRow [data-key="saturn"]');
  await wait(() => window.__GAIA_DOKU__.engine.solarFocusKey === 'saturn' && !window.__GAIA_DOKU__.engine.inFlight);
  await quiet('at Saturn');
  await use('#modeMap');
  await wait(() => window.__GAIA_DOKU__.engine.mode === 'map');
  assert.equal(await $('#exploreHint').isVisible(), false, 'No tip without being asked');
  await key('g');
  assert.equal(await $('#eiTitle').innerText(), 'Star Map');
  await key('Escape');
  assert.equal(await $('#exploreIntro').isVisible(), false);
  return { touch };
}
