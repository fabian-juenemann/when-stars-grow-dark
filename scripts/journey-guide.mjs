// Begin with a fresh browser context. Move the real Story playhead to the
// end, then leave the final camera movement and the change of mode alone.
import assert from 'node:assert/strict';

export async function guideJourney(page, shot) {
  const $ = selector => page.locator(selector);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const use = selector => $(selector)[touch ? 'tap' : 'click']({ timeout: 8500 });
  const wait = async (fn, value, timeout = 20000) => {
    const handle = await page.waitForFunction(fn, value, { timeout });
    await handle.dispose();
  };
  const tip = $('#exploreHint');
  const tested = [];
  const lesson = async name => {
    await wait(expected => {
      const t = document.querySelector('#exploreHint');
      return t.dataset.lesson === expected && !t.hidden && t.offsetHeight > 0;
    }, name);
    const geometry = await tip.evaluate(el => {
      const box = el.getBoundingClientRect();
      return {
        outside: Math.max(0, -box.left, box.right - innerWidth, -box.top, box.bottom - innerHeight),
        clipped: el.scrollWidth - el.clientWidth,
        live: document.getElementById('guideStatus').textContent,
        focus: el.contains(document.activeElement)
      };
    });
    assert.ok(geometry.outside < 2 && geometry.clipped < 2, name + ' exceeds the screen');
    assert.ok(geometry.live, 'Announce the current lesson');
    assert.equal(geometry.focus, false, 'A tip stole focus');
    assert.equal(await $('#exploreIntro').isVisible(), false, 'Only one guide surface at a time');
    tested.push(name);
    await shot?.('guide-' + name);
  };
  const choose = id => use('#tipRoutes [data-guide-action="' + id + '"]');
  const key = value => page.keyboard.press(value);
  await wait(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'), null, 90000);
  if (await $('#btnStartStory').isVisible()) {
    if (await $('#btnGateSound').getAttribute('aria-pressed') === 'true') await use('#btnGateSound');
    await use('#btnStartStory');
  }
  await wait(() => {
    const { engine } = window.__GAIA_DOKU__;
    return engine.mode === 'film' && !engine.paused && !document.getElementById('seek').disabled;
  }, null, 65000);
  assert.equal(await tip.isVisible(), false);
  await $('#seek').press('End');
  await wait(() => window.__GAIA_DOKU__.engine.mode === 'free');
  const tutorial = $('#flightTutorial');
  const first = async name => {
    await wait(expected => {
      const t = document.querySelector('#flightTutorial');
      return t.dataset.step === expected && !t.hidden && !t.classList.contains('travelling');
    }, name);
    const state = await page.evaluate(() => {
      const box = document.getElementById('flightCard').getBoundingClientRect();
      const close = document.getElementById('endFlight');
      const target = document.querySelector('.flight-target');
      const spot = document.getElementById('flightSpot').getBoundingClientRect();
      const at = r => document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        outside: Math.max(0, -box.left, box.right - innerWidth, -box.top, box.bottom - innerHeight),
        centred: Math.abs(box.left + box.width / 2 - innerWidth / 2) < 1 &&
          Math.abs(box.top + box.height / 2 - innerHeight / 2) < 1,
        close: close.contains(at(close.getBoundingClientRect())),
        clear: ['btnCc', 'btnSound'].every(id => {
          const el = document.getElementById(id);
          const r = el.getBoundingClientRect();
          return el.contains(at(r)) && r.bottom < box.top;
        }),
        hit: target?.contains(at(spot)),
        rim: target?.contains(document.elementFromPoint(spot.right, spot.y + spot.height / 2)),
        overlap: target && box.top < spot.bottom && box.bottom > spot.top &&
          box.left < spot.right && box.right > spot.left,
        status: document.getElementById('guideStatus').textContent
      };
    });
    assert.ok(state.outside < 2 && state.close, 'Exit stays reachable on ' + name);
    assert.ok(state.clear, 'Keep sound and captions clear on ' + name);
    if (name !== 'star') assert.ok(state.centred, 'Centre the instructions on ' + name);
    if (['web', 'discover', 'star'].includes(name)) {
      assert.ok(state.hit && !state.overlap, 'The spotlight misses the action on ' + name);
      if (name === 'star') assert.ok(state.rim, 'The visible ring must also be clickable');
    }
    assert.ok(state.status, 'Announce the step');
    assert.equal(await tip.isVisible(), false);
    assert.equal(await $('#exploreIntro').isVisible(), false);
    tested.push(name);
    await shot?.('flight-' + name);
  };
  const origin = () => page.evaluate(() => window.__GAIA_DOKU__.engine.freePos.toArray());
  const here = await origin();
  await first('look');
  for (const selector of ['#btnCc', '#btnSound']) {
    const initial = await $(selector).getAttribute('aria-pressed');
    for (const expected of [String(initial !== 'true'), initial]) {
      await use(selector);
      await wait(([id, value]) => document.querySelector(id).getAttribute('aria-pressed') === value,
        [selector, expected]);
      assert.equal(await $('#audioPopover').isVisible(), false);
      assert.equal(await tutorial.isVisible(), true);
    }
  }
  await tutorial.focus();
  for (const item of ['endFlight', 'btnCc', 'btnSound', 'skipFlightStep']) {
    await key('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), item);
  }
  await key('Escape');
  assert.equal(await $('#btnSound').getAttribute('aria-controls'), 'audioPopover');
  await use('#btnSound');
  await $('#audioPopover').waitFor();
  await key('Escape');
  await $('#audioPopover').waitFor({ state: 'hidden' });
  assert.equal(await tutorial.isVisible(), false);
  assert.deepEqual(await origin(), here);
  await key('g');
  assert.equal(await $('#eiTitle').innerText(), 'Milky Way');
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
  assert.deepEqual(await origin(), here, 'Browsing the guide must preserve the camera');
  await use('#btnFreeGuide');
  await use('#btnPractise');
  await first('look');
  // Skip just the movement steps using the keyboard. The newly highlighted
  // control should receive focus without an extra Tab.
  await key('Shift+Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'skipFlightStep');
  for (const step of ['in', 'out', 'web']) {
    await key('Enter');
    await first(step);
  }
  assert.ok(await $('.flight-target[data-domain="web"]:focus').count());
  await key('Escape');
  await key('g');
  await use('#btnPractise');
  await first('look');
  const aim = () => page.evaluate(() => window.__GAIA_DOKU__.engine.camera.quaternion.toArray());
  const originalAim = await aim();
  const client = touch ? await page.context().newCDPSession(page) : null;
  const { width, height } = page.viewportSize();
  const y = Math.floor(height * .3);
  const x = Math.floor(width / 2);
  const gesture = async steps => {
    for (const [i, points] of steps.entries()) {
      await client.send('Input.dispatchTouchEvent', {
        type: i === 0 ? 'touchStart' : 'touchMove',
        touchPoints: points.map((x, id) => ({ id, x, y, radiusX: 2, radiusY: 2 }))
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  if (touch) await gesture([[x], [x + 10], [x + 20], [x + 40]]);
  else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y, { steps: 5 });
    await page.mouse.up();
  }
  await first('in');
  assert.notDeepEqual(await aim(), originalAim);
  assert.match(await $('#flightInstruction').innerText(), touch ? /Spread/ : /Hold W/);
  const spread = [48, 51, 56, 61, 70].map(gap => [x - gap, x + gap]);
  const pinch = [...spread].reverse();
  if (touch) await gesture(pinch);
  else await key('s');
  assert.equal(await tutorial.getAttribute('data-step'), 'in', 'Wrong way passed the exercise');
  const move = async (direction, expected) => {
    if (touch) await gesture(direction === 'w' ? spread : pinch);
    else await page.keyboard.down(direction);
    try {
      await first(expected);
      if (!touch) {
        const pos = await origin();
        // Keep holding the old key and simulate keyboard auto-repeat.
        await page.keyboard.down(direction);
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        assert.deepEqual(await origin(), pos, 'The previous key moved the camera after the step');
        const keys = await page.evaluate(() => window.__GAIA_DOKU__.engine.keys);
        assert.equal(keys.f + keys.b, 0);
      }
    } finally { if (!touch) await page.keyboard.up(direction); }
  };
  await move('w', 'out');
  const closer = await origin();
  assert.ok(Math.hypot(...closer) < Math.hypot(...here));
  await move('s', 'web');
  assert.ok(Math.hypot(...await origin()) > Math.hypot(...closer));
  await client?.detach();
  await use('.flight-target[data-domain="web"]');
  await first('discover');
  await use('.flight-target[data-domain="discover"]');
  await first('star');
  const source = await $('.flight-target.sky-pin').getAttribute('data-object');
  assert.ok(source);
  await use('.flight-target');
  assert.equal(await tutorial.isVisible(), false);
  assert.equal(await $('.flight-target').count(), 0);
  await lesson('star');
  assert.ok((await $('#caseDrawer').innerText()).includes(source), 'Opened the star behind the ring');
  await key('g');
  assert.equal(await $('#exploreIntro').isVisible(), true);
  await key('Escape');
  await key('g');
  await use('#eiBody [data-guide-action="curve"]');
  await wait(() => {
    const box = document.getElementById('lcCanvas').getBoundingClientRect();
    return box.bottom > 0 && box.top < innerHeight && document.activeElement?.id === 'phaseSlider';
  });
  await use('#btnCloseCase');
  await wait(() => window.__GAIA_DOKU__.engine.mode === 'free');
  await use('[data-domain="web"]');
  await lesson('web');
  await use('#btnFreeSurvey');
  await lesson('survey');
  await key('g');
  await use('#btnPractise');
  await first('look');
  assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.engine.realGalaxiesVisible), false);
  await use('#endFlight');
  await use('[data-domain="web"]');
  await wait(() => {
    const { engine } = window.__GAIA_DOKU__;
    return engine.freeStopKey === 'web' && !engine.inFlight;
  });
  await key('g');
  await use('#eiBody [data-guide-action="view:M31"]');
  await lesson('nearby');
  await use('[data-domain="solar"]');
  await lesson('solar');
  await choose('saturn');
  await lesson('orbit');
  assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.engine.solarFocusKey), 'saturn');
  if (await $('#btnSolDetails').isVisible()) {
    await use('#btnSolDetails');
    assert.equal(await $('#btnSolDetails').getAttribute('aria-expanded'), 'true');
  }
  await use('#solChildren button:has-text("Titan")');
  await wait(() => window.__GAIA_DOKU__.engine.solarFocusKey === 'titan');
  assert.equal(await tip.isVisible(), false, 'Changing moons must not repeat the orbit lesson');
  await use('#modeMap');
  await lesson('map');
  await choose('list');
  await $('#caseSearch:focus').waitFor();
  await key('Escape');
  await key('g');
  assert.equal(await $('#eiTitle').innerText(), 'Star Map');
  await use('#btnEiSkip');
  await key('g');
  assert.equal(await $('#btnEiSkip').innerText(), 'Restore tips');
  await use('#btnEiSkip');
  await lesson('map');
  await use('#btnDismissExploreHint');
  await key('g');
  await key('Escape');
  assert.equal(await $('#exploreIntro').isVisible(), false);
  return { touch, tested };
}
