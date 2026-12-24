import assert from 'node:assert/strict';
import { inFlight, press } from './quiet-edges.mjs';

// Start on the gate. Only observe the engine. All navigation uses the visible HUD.
export async function scaleJourney(page, shot) {
  const $ = selector => page.locator(selector);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const use = selector => press(page, selector, css => touch ? $(css).tap() : $(css).click());
  const wait = async (fn, arg) => (await page.waitForFunction(fn, arg, { timeout: 35000 })).dispose();
  const button = key => '#qDepth [data-key="' + key + '"]';
  const position = () => page.evaluate(() => window.__GAIA_DOKU__.engine.camera.position.toArray());
  const travelled = eye => wait(eye => {
    const p = window.__GAIA_DOKU__.engine.camera.position;
    return Math.hypot(p.x - eye[0], p.y - eye[1], p.z - eye[2]) > .0001;
  }, eye);
  const result = { touch, views: [] };
  async function arrive(stop, level = stop) {
    await wait(stop => {
      const e = window.__GAIA_DOKU__.engine;
      return e.mode === 'free' && !e.inFlight && e.freeStopKey === stop &&
        e.activeSceneKey === (stop === 'solar' ? 'solar' : 'cosmic');
    }, stop);
    await wait(level => document.querySelector('#qDepth [aria-current=true]')?.dataset.key === level, level);
    assert.equal(await $('#qDepth [aria-current=true]').count(), 1);
    await page.mouse.move(3, 3);
    // Close to a body the row steps back. Everywhere else each place is a whole, uncovered target with a picture and a name.
    const info = await page.evaluate(() => {
      const row = document.querySelector('#qRow'), bounds = row.getBoundingClientRect(), issues = [];
      const buttons = document.body.classList.contains('q-in') ? [] : [...row.children];
      for (const b of [...document.querySelectorAll('#qDepth button'), ...buttons]) {
        const r = b.getBoundingClientRect(), label = b.dataset.key || 'back';
        if (b.closest('#qRow') && (r.left < -1 || r.right > innerWidth + 1)) continue; // further along the row
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1 || r.width < 44 || r.height < 44) issues.push('Bounds ' + label);
        if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) issues.push('Covered ' + label);
      }
      for (const b of buttons) if (!b.matches('.q-back') && (!b.querySelector('b').textContent || !b.querySelector('img').naturalWidth)) issues.push('Picture or name missing ' + b.dataset.key);
      return { width: Math.round(bounds.width), height: Math.round(bounds.height), places: buttons.length, issues };
    });
    assert.deepEqual(info.issues, [], stop + ' edges ' + JSON.stringify(info));
    result.views.push({ stop, ...info });
  }
  await $('#btnStartExplore').waitFor();
  await use('#btnStartExplore');
  await wait(() => window.__GAIA_DOKU__.engine.mode === 'free');
  await inFlight(page);
  await arrive('discover', 'galaxy');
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
  } else {
    await page.mouse.move(point.x, point.y);
    // The wheel flies to where the visitor looks, and only for as long as it turns.
    await page.mouse.wheel(0, 120);
    await travelled(start);
    await wait(() => !window.__GAIA_DOKU__.engine.keys.b && !window.__GAIA_DOKU__.engine.keys.f);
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
  await use(button('galaxy'));
  await arrive('galaxy');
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
  await use(button('galaxy'));
  await arrive('galaxy');
  await use('#chooseStop');
  await $('#destSearch').fill('Solar neighbourhood');
  await use('#destGroups [data-stop="sun_gal"]');
  await arrive('sun_gal', 'galaxy');
  return result;
}
