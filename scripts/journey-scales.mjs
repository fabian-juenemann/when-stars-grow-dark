import assert from 'node:assert/strict';

// Start on the gate. Only observe the engine. All navigation uses the visible HUD.
export async function scaleJourney(page, shot) {
  const $ = selector => page.locator(selector);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const use = selector => touch ? $(selector).tap() : $(selector).click();
  const wait = async (fn, arg) => (await page.waitForFunction(fn, arg, { timeout: 35000 })).dispose();
  const button = key => '#freeBar .free-dom-btn[data-domain="' + key + '"]';
  const position = () => page.evaluate(() => window.__GAIA_DOKU__.engine.camera.position.toArray());
  const travelled = eye => wait(eye => {
    const p = window.__GAIA_DOKU__.engine.camera.position;
    return Math.hypot(p.x - eye[0], p.y - eye[1], p.z - eye[2]) > .0001;
  }, eye);
  const result = { touch, views: [] };
  async function arrive(stop, scale = stop) {
    await wait(stop => {
      const e = window.__GAIA_DOKU__.engine;
      return e.mode === 'free' && !e.inFlight && e.freeStopKey === stop &&
        e.activeSceneKey === (stop === 'solar' ? 'solar' : 'cosmic');
    }, stop);
    assert.deepEqual(await $('#freeBar .free-dom-btn').allTextContents(), ['Cosmic Web', 'Milky Way', 'Solar System']);
    assert.equal(await $('#freeBar .free-dom-btn[aria-pressed=true]').count(), 1);
    assert.equal(await $(button(scale)).getAttribute('aria-pressed'), 'true');
    if (stop === scale) assert.equal(await $('#chooseStop span').textContent(), 'Places');
    const info = await page.evaluate(() => {
      const dock = document.querySelector('#freeBar .free-dock');
      const bounds = dock.getBoundingClientRect();
      const buttons = [...dock.querySelectorAll('.free-stops button, .free-keys > button')]
        .filter(b => b.getClientRects().length);
      const issues = [];
      const rects = buttons.map(b => b.getBoundingClientRect());
      buttons.forEach((b, i) => {
        const r = rects[i], label = b.id || b.dataset.domain;
        if (r.left < Math.max(0, bounds.left) - 1 || r.right > Math.min(innerWidth, bounds.right) + 1 ||
            r.bottom > innerHeight + 1 || r.top < 0 || r.width < 24 || r.height < 24) issues.push('Bounds ' + label);
        if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) issues.push('Covered ' + label);
        if (b.matches('.free-dom-btn') && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1))
          issues.push('Clipped ' + label);
        for (const q of rects.slice(0, i)) {
          if (Math.min(q.right, r.right) - Math.max(q.left, r.left) > 1 &&
              Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 1) issues.push('Overlap ' + label);
        }
      });
      return { width: Math.round(bounds.width), height: Math.round(bounds.height), issues };
    });
    assert.deepEqual(info.issues, [], stop + ' dock ' + JSON.stringify(info));
    result.views.push({ stop, ...info });
  }
  await $('#btnStartExplore').waitFor();
  await use('#btnStartExplore');
  await wait(() => window.__GAIA_DOKU__.engine.mode === 'free');
  await use('#endFlight');
  await arrive('discover');
  await use(button('web'));
  await arrive('web');
  await shot?.('scales-web');
  const start = await position();
  const point = await page.evaluate(() => {
    for (const fy of [.4, .52, .33, .61]) for (const fx of [.5, .38, .62]) {
      const x = Math.round(innerWidth * fx), y = Math.round(innerHeight * fy);
      if ([-48, -22, 0, 22, 48].every(d => document.elementFromPoint(x + d, y)?.id === 'view')) return { x, y };
    }
  });
  assert(point, 'No clear part of the sky for flight controls');
  if (touch) {
    const input = await page.context().newCDPSession(page);
    const gesture = (type, radius) => input.send('Input.dispatchTouchEvent', {
      type, touchPoints: radius ? [-1, 1].map((sign, i) => ({ id: i + 1, x: point.x + sign * radius, y: point.y })) : []
    });
    try {
      await gesture('touchStart', 22);
      for (const radius of [28, 36, 44, 48]) await gesture('touchMove', radius);
    } finally {
      await gesture('touchEnd', 0);
      await input.detach();
    }
    await travelled(start);
    assert.equal(await $('#freeMul').textContent(), 'Auto');
  } else {
    await page.mouse.move(point.x, point.y);
    // Scrolling in can acquire a galaxy even when no HTML label is present.
    // Test speed trim before acquiring a target. webJourney tests the approach.
    await page.mouse.wheel(0, 16);
    await wait(() => parseFloat(document.querySelector('#freeMul').textContent) < 1);
    result.trim = await $('#freeMul').textContent();
    assert.equal(result.trim, '0.98×', 'A small wheel delta should trim speed gently');
    assert.deepEqual(await position(), start, 'Trimming should preserve the starting view');
    if (await $('#freeSpeedWrap').isVisible()) {
      await use('#freeSpeedWrap');
      await wait(() => document.querySelector('#freeMul').textContent === 'Auto');
    }
    await page.keyboard.down('w');
    try {
      await page.keyboard.down('ArrowUp');
      await page.keyboard.up('w');
      await page.keyboard.down('Shift');
      const held = await page.evaluate(() => {
        const { f, boost } = window.__GAIA_DOKU__.engine.keys;
        return [f, boost];
      });
      assert.deepEqual(held, [1, 1], 'The arrow should still fly after W is released');
      await travelled(start);
    } finally {
      for (const key of ['w', 'ArrowUp', 'Shift']) await page.keyboard.up(key);
    }
    await wait(() => !window.__GAIA_DOKU__.engine.keys.f && !window.__GAIA_DOKU__.engine.keys.boost);
  }
  result.travel = Math.hypot(...(await position()).map((n, i) => n - start[i]));
  await use(button('discover'));
  await arrive('discover');
  assert.equal(await $('#freeMul').textContent(), 'Auto');
  // Sample the projected Galactic disc in the actual camera, excluding the faint outer edge.
  result.disc = await page.evaluate(() => {
    const c = window.__GAIA_DOKU__.engine.camera;
    const project = (x, z) => c.position.clone().set(x, 0, z).project(c);
    const core = project(0, 0);
    const edge = Array.from({ length: 64 }, (_, i) => project(.85 * Math.cos(i * Math.PI / 32), .85 * Math.sin(i * Math.PI / 32)));
    const extent = axis => {
      const values = edge.map(p => p[axis]);
      return (Math.max(...values) - Math.min(...values)) / 2;
    };
    return { centre: core.toArray(), width: extent('x'), height: extent('y') };
  });
  const { centre, width, height } = result.disc;
  assert(centre.every(n => Math.abs(n) <= 1) && Math.max(width, height) >= .31, 'Milky Way is out of frame or too small');
  await shot?.('scales-milky-way');
  await use(button('solar'));
  await arrive('solar');
  assert.equal(await $('#freeBar button').filter({ hasText: /Milky Way/i }).count(), 1);
  await use(button('discover'));
  await arrive('discover');
  await use('#chooseStop');
  await $('#destSearch').fill('Solar neighbourhood');
  await use('#destGroups [data-stop="sun_gal"]');
  await arrive('sun_gal', 'discover');
  return result;
}
