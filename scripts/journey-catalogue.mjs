import assert from 'node:assert/strict';
import { inFlight, press } from './quiet-edges.mjs';

// Start at the loaded gate. Keep both catalogue entry points and the return
// from a real flight in the same visit, including on a touch profile.
export async function catalogueJourney(page, shot) {
  const $ = selector => page.locator(selector);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const use = selector => press(page, selector, css => touch ? $(css).tap() : $(css).click());
  const wait = async (fn, arg) => (await page.waitForFunction(fn, arg, { timeout: 35000 })).dispose();
  const result = { touch, views: [], categories: {} };
  const measure = async name => {
    const stats = await $('#chartDialog').evaluate(d => {
      const b = d.getBoundingClientRect();
      const close = d.querySelector('#chartClose'), c = close.getBoundingClientRect();
      return {
        width: Math.round(b.width), height: Math.round(b.height), overflow: d.scrollWidth - d.clientWidth,
        clipped: b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1,
        close: close.contains(document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2))
      };
    });
    assert(stats.overflow <= 1 && !stats.clipped && stats.close, name + ' ' + JSON.stringify(stats));
    result.views.push({ name, ...stats });
  };
  const count = async text => {
    await wait(expected => document.querySelector('#chartCount').textContent === expected, text);
  };
  const title = () => $('#chartTitle').textContent();
  const entries = () => $('#chartRows [data-entry]').evaluateAll(nodes => nodes.map(n => n.dataset.entry));
  await $('#btnStartExplore').waitFor();
  await use('#btnStartExplore');
  await wait(() => window.__GAIA_DOKU__.engine.mode === 'free' && !window.__GAIA_DOKU__.engine.inFlight);
  await inFlight(page);
  async function quasars() {
    await use('#chooseStop');
    await use('#destKinds [data-kind="quasars"]');
    await use('#destGroups [data-stop="catalogue:quasars"]');
    await $('#chartDialog[open]').waitFor();
    assert.equal(await $('#destinations[open]').count(), 0);
    assert.equal(await title(), 'Quasars');
    assert(!await $('#chartLookup:focus').count(), 'A keyboard should not cover the catalogue on opening');
  }
  await quasars();
  await count('1 to 5 of 8,000');
  await page.keyboard.press('Escape');
  await $('#qFind:focus').waitFor();
  await quasars();
  await use('#chartSkies [data-sky="north"]');
  await count('1 to 5 of 7,378');
  await use('#chartSkies [data-sky="south"]');
  await count('1 to 5 of 622');
  const first = await entries();
  await use('#chartLater');
  await count('6 to 10 of 622');
  const second = await entries();
  assert.equal(new Set([...first, ...second]).size, 10);
  assert.equal(await $('#chartRows [data-entry]').filter({ hasText: /south/ }).count(), 5);
  await measure('southern sky');
  await shot?.('catalogue-quasars');
  const id = result.visited = second[1];
  const entry = '#chartRows [data-entry="' + id + '"]';
  await use(entry);
  assert.equal(await title(), 'Quasar');
  assert((await $('#chartRef').innerText()).includes(id));
  await measure('details');
  await use('#chartReturn');
  await $(entry + ':focus').waitFor();
  await use('#chartRows [data-visit="' + id + '"]');
  await wait(id => {
    const e = window.__GAIA_DOKU__.engine;
    return !e.inFlight && e.surveySelection?.id === id && e.surveyUsage.weight > .9;
  }, id);
  await use('#chartFind');
  await $(entry + '[aria-current=true]:focus').waitFor();
  assert.deepEqual(await entries(), second);
  assert.equal(await $('#chartSkies [data-sky=south]').getAttribute('aria-pressed'), 'true');
  await use('#chartEarlier');
  assert.deepEqual(await entries(), first);
  await use('#chartReturn');
  await measure('groups');
  await shot?.('catalogue-groups');
  const groups = await $('#chartPresets [data-category]').evaluateAll(nodes => nodes.map(n => n.dataset.category));
  assert.deepEqual(groups, ['quasars', 'active', 'spirals', 'ellipticals', 'lenticulars', 'irregulars', 'desi', 'other']);
  for (const group of groups) {
    await use('#chartPresets [data-category="' + group + '"]');
    await $('#chartRows [data-entry]:visible').first().waitFor();
    assert.equal((await entries()).length, 5);
    result.categories[group] = await $('#chartCount').textContent();
    await use('#chartReturn');
  }
  await use('#chartPresets [data-row="RGAL:2522"]');
  assert.equal(await title(), 'Active nucleus');
  await $('#chartLookup').fill('bad row');
  await $('#chartLookup').press('Enter');
  await $('#chartNotice:visible').waitFor();
  await $('#chartLookup').fill('rgal 1198');
  await $('#chartLookup').press('Enter');
  await wait(() => document.querySelector('#chartRef').textContent.includes('RGAL:1198'));
  assert.equal(await title(), 'Spiral galaxy');
  await use('#chartClose');
  await $('#chartFind:focus').waitFor();
  return result;
}
