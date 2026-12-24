// The caller owns the Playwright page, browser, timeouts and screenshots.
// All travel starts with an actual pointer or keyboard event.
import assert from 'node:assert/strict';
import { inFlight, press } from './quiet-edges.mjs';

export async function starJourney(page, shot) {
  const $ = selector => page.locator(selector);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const hit = node => touch ? node.tap() : node.click();
  const use = target => typeof target === 'string' ? press(page, target, css => hit($(css))) : hit(target);
  const key = name => page.keyboard.press(name);
  const wait = async (label, check, arg) => {
    try {
      const match = await page.waitForFunction(check, arg, { timeout: 35000 });
      await match.dispose();
    } catch (cause) {
      const state = await page.evaluate(() => {
        const {engine, hud, audio} = window.__GAIA_DOKU__;
        return { mode: engine.mode, scene: engine.activeSceneKey, star: hud.currentCase?.id,
          focus: document.activeElement?.outerHTML.slice(0, 170), voice: audio.activeCueId,
          playing: audio.isVoiceSpeaking('case'), curve: document.querySelector('#lcCaption')?.textContent };
      });
      throw new Error(label + '. Last state ' + JSON.stringify(state), {cause});
    }
  };
  const arrived = async (id, origin) => {
    await wait('One action from ' + origin + ' should open Gaia ' + id, expected => {
      const { engine, hud } = window.__GAIA_DOKU__;
      return engine.mode === 'case' && engine.activeSceneKey === 'hypotheses' &&
        hud.currentCase?.id === expected && !document.querySelector('#curveTools').hidden &&
        !/loading/i.test(document.querySelector('#lcCaption').textContent);
    }, id);
    assert.equal(await $('#caseId').textContent(), 'Gaia DR4 ' + id, 'Incorrect source in the study');
    assert.match(await $('#btnCloseCaseLabel').textContent(), origin === 'map' ? /Star Map/i : /Explore|Free Flight/i);
    assert.equal(await $('#starIndex').isVisible(), false, 'Study covered by the results');
  };
  const back = async (origin, keyboard = false) => {
    if (keyboard) await key('Escape');
    else await use('#btnCloseCase');
    await wait('Return to ' + origin + ' and stop the previous narration', mode => {
      const {engine, audio} = window.__GAIA_DOKU__;
      return engine.mode === mode && engine.activeSceneKey === 'cosmic' &&
        !audio.isVoiceSpeaking('case') && document.querySelector('#caseDrawer').hidden &&
        (mode === 'map' || engine.freeStopKey === 'located');
    }, origin);
  };

  await $('#btnStartExplore').waitFor();
  assert.equal(await $('html').getAttribute('lang'), 'en-GB');
  for (const id of ['#btnGateSound', '#btnGateCc']) {
    if (await $(id).getAttribute('aria-pressed') === 'false') await use(id);
  }
  await use('#btnStartExplore');
  await wait('Explore should open in the sky', () => window.__GAIA_DOKU__.engine.mode === 'free');
  await inFlight(page);
  await wait('Discovery should settle before selecting a star', () => {
    const e = window.__GAIA_DOKU__.engine;
    return e.freeStopKey === 'discover' && e.activeSceneKey === 'cosmic' && !e.inFlight;
  });
  if (await page.evaluate(() => !window.__GAIA_DOKU__.audio.voiceEnabled)) {
    await use('#btnSound');
    await use('#apVoiceMute');
    await use('#btnSound');
  }
  const first = await $('.sky-pin.is-star:visible').first().getAttribute('data-object');
  const pin = $('.sky-pin[data-object="' + first + '"]');
  assert.match(await pin.getAttribute('aria-label'), /Fly to star/i);
  // A star with a report may have no recording yet. Then it has to stay silent instead of telling the text of an older catalogue.
  const cue = await page.evaluate(id => window.__GAIA_DOKU__.narration.caseCues?.[id] ?? null, first);
  if (!touch) {
    await pin.hover();
    await $('#pinCurve svg').waitFor();
    assert.match(await $('#pinReader .pin-fly').textContent(), /Fly to star/i);
  }
  await shot?.('stars-discover');
  await use(pin);
  await arrived(first, 'Explore');
  if (cue) {
  await wait('The selected star should play its recording with matching captions', expected => {
    const { audio } = window.__GAIA_DOKU__;
    const text = document.querySelector('#subtitleText').textContent.trim().replace(/\s+/g, ' ');
    return audio.isVoiceSpeaking('case') && audio.activeCueId === expected.id && audio.voiceEl.currentTime > .45 &&
      text && expected.subtitle.replace(/\s+/g, ' ').includes(text) &&
      +getComputedStyle(document.querySelector('#subtitleWrap')).opacity > .8;
  }, cue);
  await shot?.('stars-voice');
  const captions = () => touch ? use('#btnCc') : key('c');
  await captions();
  assert.equal(await $('#btnCc').getAttribute('aria-pressed'), 'false', 'CC should turn off');
  await captions();
  assert.equal(await $('#btnCc').getAttribute('aria-pressed'), 'true', 'CC should turn back on');
  const previous = await page.evaluateHandle(() => {
    const el = window.__GAIA_DOKU__.audio.voiceEl;
    return {el, time: el?.currentTime ?? 0};
  });
  try {
    await use('#btnReplayCase');
    await wait('Replay should restart the same recording', ({previous, id}) => {
      const { audio } = window.__GAIA_DOKU__;
      return audio.activeCueId === id && audio.isVoiceSpeaking('case') && audio.voiceEl.currentTime > .05 &&
        (audio.voiceEl !== previous.el || audio.voiceEl.currentTime < previous.time);
    }, {previous, id: cue.id});
  } finally { await previous.dispose(); }
  } else {
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.audio.isVoiceSpeaking('case')), false, 'A star without a recording must stay silent');
    assert.ok((await $('#caseIntro').textContent()).trim().length > 20, 'Its report should stand in the panel');
    await shot?.('stars-report');
  }
  await back('free');

  await use('#btnExploreStars');
  await $('#starResults .index-recent').waitFor();
  const choice = await $('#starIndex [data-stars="voice"]').isVisible() ? 'voice' : 'any';
  await use('#starIndex [data-stars="' + choice + '"]');
  const ids = await $('#starResults .index-row').evaluateAll(rows => rows.map(row => row.dataset.id));
  assert(ids.length >= 2, 'The list needs at least two results');
  await use('#starIndexSearch');
  await key('ArrowDown');
  assert.equal(await $('.index-open:focus').count(), 1, 'Down should focus the first star');
  await key('Enter');
  await arrived(ids[0], 'the list');
  await use('#btnNextCase');
  await arrived(ids[1], 'Next');
  await use('#caseCounter');
  await $('#starIndex').waitFor();
  assert.equal(await $('#starIndex [data-stars="' + choice + '"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await $('#starResults .index-open:focus').evaluate(n => n.closest('.index-row').dataset.id), ids[1]);
  await shot?.('stars-results');

  // Open the map explicitly. A Sun-centred view also works in portrait.
  await use('#openStarMap');
  await wait('Open Star Map should show the chart', () => window.__GAIA_DOKU__.engine.mode === 'map');
  const settled = count => wait('The map should recover its Sun-centred view', count => {
    const e = window.__GAIA_DOKU__.engine, m = e.mapOrbit;
    return e.mode === 'map' && e.visibleWalkableCount === count &&
      Math.abs(m.aimX - .53) + Math.abs(m.dist - .34) < .00004;
  }, count);
  async function layer(key, count) {
    if (await $('#btnExpandDock').isVisible()) await use('#btnExpandDock');
    await use('#btnDockFilters');
    await use('#mapDock [data-filter="' + key + '"]');
    await use('#btnMapResults');
    await use('#btnFocusSun');
    await use('#btnCollapseDock');
    await settled(count);
  }
  // With all sources visible a caption might obscure a measured point.
  // Check visible names on the sparse layer and raw picking on the full one.
  await layer('finds', 159);
  // In portrait the finds can stand so close together that no name has room. Their rings still work, see below.
  let named = null;
  const names = $('#starPins .map-target:not(.is-ctx):not([data-side="none"]):visible');
  if (touch) await page.waitForTimeout(1200);
  if (!touch || await names.count()) {
    named = await names.first().getAttribute('data-pin-id');
    const label = $('#starPins [data-pin-id="' + named + '"]');
    assert.match(await label.getAttribute('aria-label'), /Fly to star/i);
    const caption = label.locator('span');
    if (!touch) {
      await caption.hover();
      await $('#starHoverTip').waitFor();
      assert.match(await $('#starHoverTip small').textContent(), /Fly to star/i);
    }
    await shot?.('stars-map-label');
    await use(caption);
    await arrived(named, 'map');
    await back('map', true);
    await settled(159);
  }

  // The actual ring must also take the visitor to its star in one action.
  const ring = $('#starPins .map-target:not(.is-ctx):not(.is-crowded):visible').first();
  const ringId = await ring.getAttribute('data-pin-id');
  assert.match(await ring.getAttribute('aria-label'), /Fly to star/i);
  await use(ring);
  await arrived(ringId, 'map');
  await back('map');
  await settled(159);
  await layer('all', 2648);

  // Project catalogue positions independently of the application's picker.
  const point = await page.evaluate(() => {
    const {camera, allStars} = window.__GAIA_DOKU__.engine;
    const rect = document.querySelector('#view').getBoundingClientRect();
    const labelled = new Set(Array.from(document.querySelectorAll('.map-target'), n => n.dataset.pinId));
    const hits = [], pos = camera.position.clone();
    for (const s of allStars) {
      const l = s.gal_l * Math.PI / 180, b = s.gal_b * Math.PI / 180, r = s.distLy / 50000;
      pos.set(.53-r*Math.cos(b)*Math.cos(l), .0013+r*Math.sin(b), r*Math.cos(b)*Math.sin(l)).project(camera);
      if (!(Math.abs(pos.z) <= 1 && Math.abs(pos.x) < 1 && Math.abs(pos.y) < 1)) continue;
      const x = Math.round(rect.left + (1+pos.x)*rect.width/2);
      const y = Math.round(rect.top + (1-pos.y)*rect.height/2);
      hits.push({x, y, id: s.id, featured: s.isShowcase, name: s.shortName});
    }
    return hits.sort((a,b) => Number(b.featured)-Number(a.featured)).find(p =>
      !labelled.has(p.id) && Math.hypot(p.x-rect.width/2,p.y-rect.height/2) > 30 &&
      p.x > 16 && p.x < rect.width-16 && p.y > 70 && p.y < rect.height-20 &&
      document.elementFromPoint(p.x,p.y)?.id === 'view' &&
      !hits.some(q => q !== p && Math.hypot(p.x-q.x,p.y-q.y) < 10));
  });
  assert(point, 'Expected an unobstructed Gaia point without a label');
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else {
    await page.mouse.move(point.x, point.y);
    await $('#starHoverTip').waitFor();
    const source = 'Gaia DR4 ' + point.id;
    assert.equal(await $('#starHoverTip strong').textContent(), point.name || source);
    const lines = (await $('#starHoverTip').innerText()).split(/\n| · /);
    assert.ok(lines.includes(source), 'The hover card should identify the projected source');
    assert.match(await $('#starHoverTip small').textContent(), /Fly to star/i);
    await shot?.('stars-map-point');
    await page.mouse.click(point.x, point.y);
  }
  await arrived(point.id, 'map');
  await back('map');

  await use('#btnExpandDock');
  const search = $('#caseSearch');
  const row = $('#caseList .case-row');
  await search.fill('Gaia DR4 ' + first);
  await key('ArrowDown');
  assert.equal(await row.getAttribute('data-id'), first);
  assert.equal(await row.evaluate(n => n === document.activeElement), true, 'Down should select the matching result');
  await row.locator('.map-action').waitFor();
  assert.match(await row.locator('.map-action').textContent(), /Fly to star/);
  await shot?.('stars-map-list');
  await key('Enter');
  await arrived(first, 'map');
  await back('map');
  assert.equal(await search.inputValue(), 'Gaia DR4 ' + first, 'Returning to the map should preserve the search');
  await shot?.('stars-map-return');
  return {touch, first, narrated: ids.slice(0,2), label: named, ring: ringId, point: point.id, list: first};
}
