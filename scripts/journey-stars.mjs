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
    assert.match(await $('#btnCloseCaseLabel').textContent(), /Explore|Free Flight/i);
    assert.equal(await $('#starIndex').isVisible(), false, 'Study covered by the results');
  };
  const back = async (origin, keyboard = false) => {
    if (keyboard) await key('Escape');
    else await use('#btnCloseCase');
    await wait('Return to ' + origin + ' and stop the previous narration', () => {
      const {engine, audio} = window.__GAIA_DOKU__;
      return engine.mode === 'free' && engine.activeSceneKey === 'cosmic' &&
        !audio.isVoiceSpeaking('case') && document.querySelector('#caseDrawer').hidden &&
        engine.freeStopKey === 'located';
    });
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
  // A sky that nobody touches shows no names. The first touch brings them back.
  if (touch) { await page.touchscreen.tap(200, 640); await page.waitForTimeout(800); }
  const first = await $('.story-name.on').first().getAttribute('data-object');
  const pin = $('.story-name[data-object="' + first + '"]');
  assert.match(await pin.getAttribute('aria-label'), /Fly to this star and hear its story/i);
  // A star with a report may have no recording yet. Then it has to stay silent instead of telling the text of an older catalogue.
  const cue = await page.evaluate(id => window.__GAIA_DOKU__.narration.caseCues?.[id] ?? null, first);
  if (!touch) {
    await pin.hover();
    assert.ok((await pin.textContent()).trim().length > 5, 'The gold star should carry its title');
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

  // The list of stars belongs to Explore. The view near the Sun also works in portrait.
  await use('#openStarList');
  await wait('Stars by cause should open the list in Explore', () => window.__GAIA_DOKU__.engine.mode === 'free' && !document.querySelector('#mapDock').hidden);
  async function layer(key) {
    if (!await $('#mapDock').isVisible()) await use('#btnStars');
    if (!await $('#dockMore').isVisible()) await use('#btnDockFilters');
    await use('#mapDock [data-filter="' + key + '"]');
    await use('#btnMapResults');
    await use('#mapDock [data-stop="sun_gal"]');
    await use('#btnCollapseDock');
    await wait('The view should arrive near the Sun with the kind ' + key, key => {
      const e = window.__GAIA_DOKU__.engine;
      return e.freeStopKey === 'sun_gal' && !e.inFlight && e.mapFilter === key && e.visibleWalkableCount > 0;
    }, key);
    if (touch) { await page.touchscreen.tap(30, 640); await page.waitForTimeout(500); }
  }
  // With all sources visible a caption might obscure a measured point.
  // Check the names of the gold stars on the sparse layer and raw picking on the full one.
  // Both parts of a gold star take the visitor there in one action: its title and its ring.
  const names = $('#storyNames .story-name.on'), gold = [];
  for (const [part, asleep] of [['span', true], ['i', false]]) {
    await layer('finds');
    // The names of a resting picture are away. A visitor who reaches for one moves the mouse and wakes them.
    if (!touch) for (const x of [700, 720]) await page.mouse.move(x, 90);
    await names.first().waitFor();
    const id = await names.first().getAttribute('data-object'), label = $('#storyNames [data-object="' + id + '"]');
    assert.match(await label.getAttribute('aria-label'), /Fly to this star and hear its story/i);
    if (part === 'span') await shot?.('stars-list-label');
    await use(label.locator(part));
    await arrived(id, 'the gold star'); gold.push(id);
    await back('Explore', asleep);
  }
  // While one kind is chosen, each of its stars can be visited, also without a name.
  await layer('kind:spots');
  if (!touch) await page.mouse.move(700, 90);

  // Project catalogue positions independently of the application's picker.
  const point = await page.evaluate(() => {
    const {camera, allStars} = window.__GAIA_DOKU__.engine;
    const rect = document.querySelector('#view').getBoundingClientRect();
    const labelled = new Set(Array.from(document.querySelectorAll('#explorePins button, .story-name.on'), n => n.dataset.pinId ?? n.dataset.object));
    const hits = [], pos = camera.position.clone();
    for (const s of allStars) {
      // Only a star with a measured distance has a place in this view.
      if (s.cause_kind !== 'spots' || s.distUncertain) continue;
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
    await $('#pinReader').waitFor();
    assert.ok((await $('#pinReader').innerText()).includes(point.id.slice(-6)) || (await $('#pinName').innerText()) === point.name, 'The card should identify the projected source');
    assert.match(await $('#pinReader .pin-fly').textContent(), /Fly to star|Hear its story/i);
    await shot?.('stars-list-point');
    await page.mouse.click(point.x, point.y);
  }
  await arrived(point.id, 'the sky');
  await back('Explore');

  await use('#btnStars');
  const search = $('#caseSearch');
  const row = $('#caseList .case-row');
  await search.fill('Gaia DR4 ' + first);
  await key('ArrowDown');
  assert.equal(await row.getAttribute('data-id'), first);
  assert.equal(await row.evaluate(n => n === document.activeElement), true, 'Down should select the matching result');
  await row.locator('.map-action').waitFor();
  assert.match(await row.locator('.map-action').textContent(), /Fly to star/);
  await shot?.('stars-list-search');
  await key('Enter');
  await arrived(first, 'the list');
  await back('Explore');
  assert.equal(await $('#mapDock').isVisible(), true, 'The list waits for the way back');
  assert.equal(await search.inputValue(), 'Gaia DR4 ' + first, 'The way back should preserve the search');
  // The star is straight ahead now. Whoever keeps flying forwards arrives at it.
  if (!touch) {
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(2500);
    await page.keyboard.down('w');
    try { await arrived(first, 'the flight forwards'); } finally { await page.keyboard.up('w'); }
    await back('Explore');
  }
  await shot?.('stars-list-return');
  return {touch, first, narrated: ids.slice(0,2), gold, point: point.id, list: first};
}
