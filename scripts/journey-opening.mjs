// Start on a fresh page with the opening explicitly selected.
import assert from 'node:assert/strict';

export async function openingJourney(page, shot) {
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const el = selector => page.locator(selector);
  const use = selector => touch ? el(selector).tap() : el(selector).click();
  const wait = fn => page.waitForFunction(fn);
  const press = key => page.keyboard.press(key);
  const stage = () => page.evaluate(() => {
    const { audio, engine } = window.__GAIA_DOKU__;
    return [audio.enabled, audio.ctx?.state, audio._openingUsers || 0, engine.time,
      document.activeElement?.id, document.getElementById('openingLights').childElementCount];
  });
  const timestamp = () => el('#openingTitle').evaluate(node => node.getAnimations()[0].currentTime);
  const atGate = () => wait(() => document.activeElement?.id === 'startGate');
  const idle = () => wait(() => {
    const { audio } = window.__GAIA_DOKU__;
    return !audio._openingUsers && audio.ctx.state === 'suspended';
  });
  const sounding = () => wait(() => {
    const { audio } = window.__GAIA_DOKU__;
    return audio._openingUsers === 1 && audio.ctx.state === 'running';
  });

  await el('#prologue:focus').waitFor();
  // The opening is up before the engine has loaded.
  await wait(() => window.__GAIA_DOKU__);
  assert.equal(await el('#btnStartStory').isVisible(), false);
  assert.ok((await stage())[5] > 60);
  // The first visit asks how to start. Nothing plays before the answer.
  assert.equal(await el('#openingChoice').isVisible(), true);
  assert.equal(await el('#openingTitle').evaluate(node => node.getAnimations().length), 0);
  await use('#openingQuiet');
  await wait(() => document.getElementById('openingChoice').hidden && document.activeElement?.id === 'prologue');
  await press('Space');
  await el('#openingPause').filter({ hasText: 'Resume' }).waitFor();
  await el('#openingTitle').evaluate(node => node.getAnimations()[0].ready.then(() => true));
  const held = await timestamp();
  await press('Shift+Tab');
  assert.equal((await stage())[4], 'openingSkip');
  await press('Tab');
  assert.equal((await stage())[4], 'openingSound');
  assert.equal(await timestamp(), held);
  // Each button names the next action. An extra pressed state would invert Mute.
  const sound = el('#openingSound');
  assert.equal(await sound.getAttribute('aria-pressed'), null);
  if (await sound.textContent() === 'Mute') await use('#openingPause');
  else await use('#openingSound');
  await wait(() => window.__GAIA_DOKU__.audio._openingUsers === 2);
  assert.equal((await stage())[0], false);
  await use('#openingPause');
  await idle();
  await use('#openingPause');
  await wait(() => window.__GAIA_DOKU__.audio._openingUsers === 2);
  assert.equal(await sound.textContent(), 'Mute');
  await press('m');
  await idle();
  assert.equal(await sound.textContent(), 'Play with sound');
  await press('Escape');
  await atGate();
  assert.equal(await el('#btnGateSound').getAttribute('aria-pressed'), 'false');
  // The stars of the opening stay behind the menu, at rest.
  const stars = (await stage())[5];
  assert.ok(stars > 60);
  for (const id of ['#prologue', '#startGate'])
    assert.equal(await el(id).evaluate(n => n.getAnimations({subtree:true}).filter(a => a.playState === 'running' && a.effect.target.closest('#openingField')).length), 0);
  await use('#btnGateSound');
  await sounding();
  await use('#btnGateIntro');
  await wait(() => window.__GAIA_DOKU__.audio._openingUsers === 2);
  await use('#openingSkip');
  await atGate();
  await sounding();
  assert.equal((await stage())[3], 0);
  await shot('menu');
  await use('#btnGateIntro');
  await wait(() => window.__GAIA_DOKU__.audio._openingUsers === 2);
  await wait(() => document.querySelector('#openingTitle').getAnimations()[0]?.currentTime >= 15300);
  await shot('bright');
  await wait(() => document.querySelector('#openingTitle').getAnimations()[0]?.currentTime >= 19900);
  await shot('faint');
  await wait(() => getComputedStyle(document.getElementById('openingTitle')).opacity === '1');
  await shot('title');
  await atGate();
  await sounding();
  assert.deepEqual(await stage(), [false, 'running', 1, 0, 'startGate', stars]);
  assert.equal(await el('#btnGateMusic').isVisible(), false);
  await use('#btnStartStory');
  await wait(() => window.__GAIA_DOKU__.engine.time > .6);
  // They leave with the menu.
  await wait(() => !document.getElementById('openingLights').childElementCount && document.getElementById('openingSky').width === 1);
  const [enabled, state, channels] = await stage();
  assert.deepEqual([enabled, state, channels], [true, 'running', 0]);
  return { touch, title: true, musicAtMenu: true, story: true };
}
