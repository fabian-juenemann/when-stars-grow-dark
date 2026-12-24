import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { duration } = JSON.parse(readFileSync(new URL('../data/narration.json', import.meta.url), 'utf8'));
const LENGTH = `${Math.floor(Math.round(duration) / 60)}:${String(Math.round(duration) % 60).padStart(2, '0')}`;

// Start with a fresh gate. Run once with native fullscreen and once with
// Permissions-Policy: fullscreen=() on the document to exercise Cinema.
// The diagnostic hook only observes the result of real user input.
export async function controlJourney(page, shot) {
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const el = selector => page.locator(selector);
  const hit = selector => el(selector)[touch ? 'tap' : 'click']({timeout: 10000});
  const key = value => page.keyboard.press(value);
  const wait = async (fn, arg, timeout = 10000) => (await page.waitForFunction(fn, arg, {timeout})).dispose();
  const focus = id => el('#' + id + ':focus').waitFor({state: 'attached', timeout: 5000});
  const pressed = async id => (await el('#' + id).getAttribute('aria-pressed')) === 'true';
  const time = () => page.evaluate(() => window.__GAIA_DOKU__.engine.time);
  const paused = value => wait(expected => {
    const {engine} = window.__GAIA_DOKU__;
    return engine.paused === expected && document.querySelector('#btnPlay').classList.contains('is-paused') === expected;
  }, value);
  const panel = async expected => {
    const open = await page.evaluate(() => [...document.querySelectorAll(
      '#audioPopover:not([hidden]), #helpPopover:not([hidden]), dialog[open]'
    )].map(n => n.id));
    assert.deepEqual(open, expected ? [expected] : [], 'Only the requested panel should be open');
    for (const [button, id] of [['btnSound', 'audioPopover'], ['btnHelp', 'helpPopover']]) {
      assert.equal(await el('#' + button).getAttribute('aria-expanded'), String(expected === id), button);
    }
    if (!expected) return;
    const clipped = await el('#' + expected).evaluate(node => {
      const r = node.getBoundingClientRect();
      return Math.max(-r.left, -r.top, r.right - innerWidth, r.bottom - innerHeight, node.scrollWidth - node.clientWidth);
    });
    assert(clipped <= 1, expected + ' exceeds the available space by ' + clipped + 'px');
  };

  await wait(() => window.__GAIA_DOKU__ && document.querySelector('#startGate.is-visible:not([inert])'), null, 90000);
  if (!await pressed('btnGateCc')) await hit('#btnGateCc');
  // The start in a window. Fullscreen has its own part further down.
  if (await pressed('btnGateFull')) await hit('#btnGateFull');
  await hit('#btnStartStory');
  await wait(() => {
    const {engine} = window.__GAIA_DOKU__;
    return !document.querySelector('#app').inert && document.querySelector('#startGate').hidden &&
      engine.mode === 'film' && !engine.paused && engine.time > 0.1;
  }, null, 60000);
  await hit('#btnPlay');
  await paused(true);
  const firstPause = await time();
  await key('Space');
  await paused(false);
  await wait(t => window.__GAIA_DOKU__.engine.time > t + 0.05, firstPause);
  await key('Space');
  await paused(true);

  await hit('#actNav [data-act="act2"]');
  await el('#actNav [data-act="act2"][aria-current="step"]').waitFor({timeout: 30000});
  assert(Math.abs((await time()) - 19.927) < 1e-6, 'Second chapter did not start at its boundary');
  await hit('#seek');
  await el('#actNav [data-act="act4"][aria-current="step"]').waitFor();
  const progress = await el('#seek').evaluate(node => Number(node.value) / Number(node.max));
  assert(Math.abs(progress - .5) < .02, 'Midpoint of performance time');
  assert.equal(Number(await el('#seek').getAttribute('max')), duration);
  assert.equal((await el('#clockEnd').textContent()).trim(), LENGTH);
  assert.match(await el('#seek').getAttribute('aria-valuetext'), new RegExp(` of ${LENGTH} · `));
  // A real mouse click also covers hybrid devices after a touch seek.
  for (const rate of [1.5, 2, 1]) {
    await el('#btnRate').click();
    assert.equal(await el('#btnRate').textContent(), rate + '×');
    assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.audio.rate), rate);
  }
  await key('1');
  await el('#actNav [data-act="act1"][aria-current="step"]').waitFor();
  await key('ArrowRight');
  await wait(() => document.querySelector('#subtitleWrap.is-visible') &&
    document.querySelector('#subtitleText').textContent.trim().length > 0);
  const held = await time();
  assert(Math.abs(Number(await el('#seek').inputValue()) - 5) < 1e-6, 'Advance five Story seconds in the opening cue');
  assert.equal((await el('#clockNow').textContent()).trim(), '0:05');
  const sameFrame = async () => {
    await paused(true);
    assert(Math.abs((await time()) - held) < 0.01, 'A control moved the paused film');
  };
  await hit('#btnCc');
  await wait(() => +getComputedStyle(document.querySelector('#subtitleWrap')).opacity === 0);
  assert(!await pressed('btnCc'));
  await key('c');
  await wait(() => +getComputedStyle(document.querySelector('#subtitleWrap')).opacity === 1);
  assert(await pressed('btnCc'));
  await shot?.('controls-captions');

  await hit('#btnSound');
  await focus('apMaster');
  await panel('audioPopover');
  const sound = await pressed('btnSound');
  for (const enabled of [!sound, sound]) {
    await key('Space');
    await wait(on => window.__GAIA_DOKU__.audio.enabled === on && document.querySelector('#apMaster').checked === on &&
      document.querySelector('#btnSound').getAttribute('aria-pressed') === String(on), enabled);
  }
  await key('Tab');
  await focus('apVoiceMute');
  await key('Tab');
  await focus('apVoiceVol');
  const volume = Number(await el('#apVoiceVol').inputValue());
  for (const target of [volume === 0 ? 1 : volume - 1, volume]) {
    await key(target > Number(await el('#apVoiceVol').inputValue()) ? 'ArrowRight' : 'ArrowLeft');
    assert.equal(await el('#apVoiceVal').textContent(), target + '%');
    assert.equal(await page.evaluate(() => Math.round(window.__GAIA_DOKU__.audio.getMix().voice * 100)), target);
  }
  const music = await pressed('apMusicMute');
  for (const enabled of [!music, music]) {
    await hit('#apMusicMute');
    assert.equal(await pressed('apMusicMute'), enabled);
    assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.audio.getMix().musicEnabled), enabled);
  }
  await shot?.('controls-audio');
  await key('Escape');
  await focus('btnSound');
  await panel(null);
  await sameFrame();

  await hit('#btnHelp');
  await focus('helpPopover');
  await panel('helpPopover');
  await key('ArrowRight');
  await sameFrame();
  await hit('#btnSound');
  await focus('apMaster');
  await panel('audioPopover');
  await key('Escape');
  await key('?');
  await focus('helpPopover');
  await key('Escape');
  await focus('btnHelp');
  await panel(null);

  await hit('#btnMethods');
  await el('#methodsDialog[open]').waitFor();
  await panel('methodsDialog');
  await key('ArrowRight');
  const layout = await el('#methodsBody').evaluate(node => ({
    overflow: node.scrollWidth - node.clientWidth,
    height: node.clientHeight / innerHeight
  }));
  assert(layout.overflow <= 1, 'Methods should not need horizontal scrolling');
  assert(layout.height > .45, 'Methods leaves too little room to read');
  const jump = el('#methodsToc select');
  if (await jump.isVisible()) {
    await jump.selectOption('m-charts');
    await focus('m-charts');
    await jump.selectOption('m-credits');
  } else await hit('#methodsToc button:last-child');
  await focus('m-credits');
  await wait(() => {
    const body = document.querySelector('#methodsBody');
    const y = document.querySelector('#m-credits').getBoundingClientRect().top;
    const r = body.getBoundingClientRect();
    return body.scrollTop > 0 && y >= r.top - 1 && y < r.bottom - 5;
  });
  await key('Escape');
  await focus('btnMethods');
  await panel(null);
  await key('i');
  await hit('#btnCloseMethods');
  await panel(null);
  await sameFrame();

  await hit('#btnHideHud');
  await focus('qDone');
  await panel(null);
  assert(await pressed('btnHideHud'));
  await hit('#qDone');
  await focus('btnHideHud');
  assert(!await pressed('btnHideHud'));

  const displayButton = await el('#btnFull').isVisible() ? '#btnFull' : '#btnSmallFull';
  const displayReady = active => wait(on => {
    const full = !!(document.fullscreenElement || document.webkitFullscreenElement);
    const cinema = document.body.classList.contains('cinema-view');
    return !(full && cinema) && (full || cinema) === on &&
      ['btnFull', 'btnSmallFull', 'btnGateFull'].every(id =>
        document.getElementById(id).getAttribute('aria-pressed') === String(on));
  }, active);
  await hit(displayButton);
  await displayReady(true);
  const cinema = await el('body.cinema-view').count() === 1;
  if (cinema) {
    await focus('btnLeaveCinema');
    assert(!await el('#transport').isVisible());
    await shot?.('controls-cinema');
    await hit('#btnLeaveCinema');
    await displayReady(false);
    await key('f');
    await displayReady(true);
    await key('Escape');
  } else {
    assert(await el('#transport').isVisible());
    await shot?.('controls-fullscreen');
    await key('f');
  }
  await displayReady(false);
  await el('#btnPlay').waitFor();
  await panel(null);
  await sameFrame();
  return {touch, display: cinema ? 'cinema' : 'fullscreen', firstPause, held, volume, sound};
}
