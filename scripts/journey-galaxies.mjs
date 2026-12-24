import assert from 'node:assert/strict';
import { inFlight, press } from './quiet-edges.mjs';

// Only read the scene to check positions and the camera after real input.
export async function galaxyJourney(page, shot) {
  const $ = selector => page.locator(selector);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const use = selector => press(page, selector, css => touch ? $(css).tap() : $(css).click());
  // The entry of a chosen galaxy opens from the panel at the edge.
  const about = async () => { await use('#viewInfoBtn'); await use('#viewInfoMore'); };
  const centre = [0, 0, 0];
  const dwarf = [-1.106674273808517, -.4137806252509065, .15958085283533746];
  const orion = [.5509013156424483, -.007140217504944803, -.011581557069137995];
  // RGAL v2 packed coordinates. Do not derive the expected target from the picker.
  const scale = words => words.map(x => x * 600 / 32767);
  const quasar = scale([16283, -20501, 1508]);
  const active = scale([-1167, -8018, -15478]);
  const results = {touch};
  const pose = () => page.evaluate(() => {
    const e = window.__GAIA_DOKU__.engine, c = e.camera;
    return {stop:e.freeStopKey, id:e.surveySelection?.id ?? null,
      eye:c.position.toArray(), q:c.quaternion.toArray(), fov:c.fov,
      survey:e.realGalaxiesVisible, moving:e.inFlight};
  });
  const project = xyz => page.evaluate(xyz => {
    const {camera:c} = window.__GAIA_DOKU__.engine;
    const rect = document.getElementById('view').getBoundingClientRect();
    const p = c.position.clone().set(...xyz);
    const distance = p.distanceTo(c.position);
    p.project(c);
    const x = rect.left + rect.width * (1+p.x)/2;
    const y = rect.top + rect.height * (1-p.y)/2;
    return {x, y, distance, ndc:p.toArray(), aspect:c.aspect,
      exposed:document.elementFromPoint(x,y)?.id === 'view'};
  }, xyz);
  async function aimed(xyz, name) {
    const p = await project(xyz);
    const [x,y,z] = p.ndc;
    assert(Math.hypot(x,y) < .02 && z >= -1 && z <= 1,
      name + ' should be in focus. Projection ' + JSON.stringify(p));
    return p;
  }
  async function settled(stop, expectedEye) {
    let result;
    try {
      result = await page.waitForFunction(({stop, expectedEye}) => {
        const e = window.__GAIA_DOKU__.engine;
        if (e.mode !== 'free' || e.activeSceneKey !== 'cosmic') return false;
        const old = document.querySelectorAll('#solarPins > *, #mapDock');
        for (const n of old) if (n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden')
          return 'Unexpected overlay ' + (n.id || n.className);
        if (e.inFlight || e.freeStopKey !== stop) return false;
        if (expectedEye && e.camera.position.toArray().some((x,i) => Math.abs(x-expectedEye[i]) > 1e-9)) return false;
        return true;
      }, {stop, expectedEye}, {timeout:35000});
    } catch (cause) {
      throw new Error('Did not arrive at ' + stop + '. Last view ' + JSON.stringify(await pose()), {cause});
    }
    const status = await result.jsonValue();
    await result.dispose();
    assert.equal(status, true, String(status));
    assert.equal(await $('dialog[open]:visible').count(), 0, 'A modal still covers ' + stop);
    const pins = await $('#explorePins .sky-pin:visible').evaluateAll(nodes => nodes.map(n => n.dataset.object));
    const limit = await page.evaluate(() => innerWidth < 620 || innerHeight < 480 ? 5 : 8);
    assert(pins.length <= limit, 'Too many labels at ' + stop + ' ' + pins);
    return pins;
  }
  async function choose(term, stop) {
    await use('#chooseStop');
    await $('#destSearch').fill(term);
    const row = '#destGroups [data-stop="' + stop + '"]:visible';
    assert.equal(await $(row).count(), 1, term + ' should have one destination');
    await use(row);
    const pins = await settled(stop);
    assert.equal(await $(row.replace(':visible','')).getAttribute('aria-current'), 'location');
    return pins;
  }
  async function back(previous) {
    assert.match(await $('#chartBack').textContent(), /previous view/i);
    await use('#chartBack');
    await settled(previous.stop, previous.eye);
    const now = await pose();
    assert.equal(now.id, previous.id);
    assert.equal(now.survey, previous.survey);
    assert(Math.abs(now.fov-previous.fov) < 1e-6);
    const dot = now.q.reduce((sum,x,i) => sum + x*previous.q[i], 0);
    assert(Math.abs(1-Math.abs(dot)) < 1e-9, 'Returning should restore the viewing direction');
  }

  await $('#btnStartExplore').waitFor();
  await use('#btnStartExplore');
  const ready = await page.waitForFunction(() => window.__GAIA_DOKU__.engine.mode === 'free');
  await ready.dispose();
  await inFlight(page);
  await settled('discover');
  await choose('Observable Universe', 'observable');
  const sky = await pose();
  const hadBack = await $('#chartBack').isVisible();
  assert.match(await $('#viewInfoTitle').textContent(), /observable universe/i);
  const sphere = await aimed(centre, 'Observable Universe');
  const span = Math.tan(sky.fov * Math.PI / 360) * Math.min(1, sphere.aspect);
  results.horizonFraction = 560 / (span * Math.sqrt(sphere.distance ** 2 - 560 ** 2));
  assert(results.horizonFraction > .25 && results.horizonFraction <= 1.001, 'The entire observable sphere should fit');
  await shot?.('galaxies-observable');

  await choose('Sagittarius Dwarf', 'view:SGR_D');
  // On a phone the names of the levels stand there for a moment after the arrival, and the label follows them. It is separate from Sagittarius A*.
  await $('#explorePins .sky-pin[data-object="SGR_D"]:visible').waitFor({ timeout: 8000 });
  const focus = await aimed(dwarf, 'Sagittarius Dwarf');
  assert(focus.distance > .17 && focus.distance < 4, 'Expected a nearby view of Sagittarius Dwarf');
  const milkyWay = await project(centre);
  results.milkyWay = milkyWay.ndc;
  assert.match(await $('#telStars').textContent(), /Sgr Dwarf/i);
  if (focus.aspect >= .32 && focus.aspect <= 2) {
    const [x,y,z] = milkyWay.ndc;
    assert(Math.max(Math.abs(x),Math.abs(y),Math.abs(z)) <= 1 && Math.hypot(x,y) > .2,
      'The view should separate the dwarf from the Milky Way');
  }
  await shot?.('galaxies-sagittarius');
  if (await $('#btnFreeLabels').isVisible()) {
    await use('#btnFreeLabels');
    assert.equal(await $('#explorePins .sky-pin:visible').count(), 0);
    await use('#btnFreeLabels');
    await $('.sky-pin[data-object="SGR_D"]').waitFor();
  }
  // An exact return must preserve a deliberate change of direction.
  if (!touch) {
    const start = await page.evaluate(() => {
      for (const fx of [.31,.69,.41,.59]) {
        const x = innerWidth * fx, y = innerHeight * .42;
        if (document.elementFromPoint(x,y)?.id === 'view') return {x,y};
      }
    });
    assert(start, 'No clear patch of sky to drag');
    await page.mouse.move(start.x,start.y);
    await page.mouse.down();
    await page.mouse.move(start.x+24,start.y+8,{steps:4});
    await page.mouse.up();
    const moved = await page.waitForFunction(xyz => {
      const c = window.__GAIA_DOKU__.engine.camera;
      return Math.abs(c.position.clone().set(...xyz).project(c).x) > .025;
    }, dwarf);
    await moved.dispose();
  }
  const satellite = await pose();
  const cloud = await choose('Orion Nebula', 'nebula:M42_ORION');
  assert.deepEqual(cloud, ['M42_ORION'], 'Orion should have no unrelated star or galaxy labels');
  const field = await aimed(orion, 'Orion Nebula');
  assert.match(await $('#telStars').textContent(), /M42|Orion/i);
  assert(field.distance < .002, 'The telescope field should fill the near view');
  await shot?.('galaxies-orion');
  await back(satellite);
  await $('.sky-pin[data-object="SGR_D"]').waitFor();
  results.returnedDwarf = (await project(dwarf)).ndc;
  await back(sky);
  await $('#chartFind').waitFor();
  await shot?.('galaxies-return');

  async function checkReturnControl(view, atCore) {
    await $('#mwBeacon').waitFor();
    await $('#qAsk').waitFor();
    const result = await page.evaluate(() => {
      const beacon = document.querySelector('#mwBeacon'), r = beacon.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const gap = node => {
        const b = node.getBoundingClientRect();
        return Math.max(b.left - r.right, r.left - b.right, b.top - r.bottom, r.top - b.bottom);
      };
      const camera = window.__GAIA_DOKU__.engine.camera;
      const home = camera.position.clone().set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
      const arrow = beacon.querySelector('.mw-arr');
      let alignment = 1;
      if (arrow && Math.hypot(home.x, home.y) > 1e-8) {
        const rotation = new DOMMatrixReadOnly(getComputedStyle(arrow).transform);
        alignment = (rotation.a * home.x - rotation.b * home.y) / Math.hypot(home.x, home.y);
      }
      return {x, y, alignment, accessible: beacon.contains(document.elementFromPoint(x, y)),
        gap: Math.min(r.left, r.top, innerWidth - r.right, innerHeight - r.bottom,
          ...Array.from(document.querySelectorAll('#qTools, #qAsk, #qRow, #viewInfoPanel'), gap))};
    });
    assert(result.accessible && result.gap >= 8 && result.alignment > .9999,
      view + ' return control ' + JSON.stringify(result));
    assert.equal(await $('#chartApproach').isVisible(), !atCore, view + ' core action');
    return result;
  }

  async function fly(id, name, source, kind, target) {
    await $('#chartDetails').waitFor();
    assert.match(await $('#chartTitle').textContent(), new RegExp(name, 'i'));
    const ref = await $('#chartRef').textContent();
    assert(ref.includes(id) && ref.includes(source), 'Unexpected catalogue reference ' + ref);
    await use('#chartScience summary');
    assert.match(await $('#chartCaveat').innerText(), /modelled/i);
    assert.match(await $('#chartCaveat').innerText(), /host galaxy is not shown/i);
    assert.match(await $('#chartFly').innerText(), /fly to source/i);
    await use('#chartFly');
    await settled(id);
    const record = await page.evaluate(() => {
      const e = window.__GAIA_DOKU__.engine;
      const r = e.surveySelection;
      return r && {id:r.id, source:r.source, nucleus:r.nucleus, family:r.family,
        xyz:[r.x,r.y,r.z], weight:e.surveyUsage.weight};
    });
    assert.equal(record?.id, id);
    assert.equal(record.source, source);
    assert.equal(record.nucleus, kind);
    assert.equal(record.family, null, 'A nucleus alone cannot establish the host morphology');
    assert(record.xyz.every((x,i) => Math.abs(x-target[i]) < 1e-10), 'Wrong catalogue position');
    assert(record.weight > .95, 'The close model should be visible');
    const caption = await $('#viewInfoTitle').textContent() + '. ' + await $('#viewInfoSummary').textContent();
    assert(caption.startsWith(name) && /model/i.test(caption), 'Name the source and say that it is a model: ' + caption);
    const model = await aimed(target, name);
    assert(model.distance > 0 && model.distance < .005, 'The camera should have reached the source');
    await shot?.('galaxies-' + kind);
    return model.distance;
  }

  // From here the quasar stands in a crowd. A click there says so, and the list leads to it.
  const point = await project(quasar);
  assert(point.exposed, 'The quasar position is obscured ' + JSON.stringify(point));
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else {
    await page.mouse.move(point.x, point.y);
    await page.mouse.click(point.x, point.y);
  }
  await $('#chartSpot span').waitFor();
  assert.match(await $('#chartSpot span').innerText(), /Fly closer to pick one/);
  await use('#chartFind');
  await use('#chartPresets [data-row="RGAL:63735"]');
  results.quasar = await fly('RGAL:63735', 'Quasar', 'SDSS', 'quasar', quasar);
  const close = await pose();
  results.returnAtQuasar = await checkReturnControl('Quasar', false);
  assert.match(await $('#chartApproach').innerText(), /core/i);
  await use('#chartApproach');
  const moved = await page.waitForFunction(eye => {
    const e = window.__GAIA_DOKU__.engine;
    return !e.inFlight && e.camera.position.toArray().some((x,i) => Math.abs(x-eye[i]) > 1e-9);
  }, close.eye, {timeout:35000});
  await moved.dispose();
  await settled(close.stop);
  results.core = (await aimed(quasar, 'Quasar core')).distance;
  assert(results.core < results.quasar / 3, 'Approaching the core should move the camera closer');
  results.returnAtCore = await checkReturnControl('Core', true);
  await shot?.('galaxies-core');
  await about();
  await $('#chartDialog[open]').waitFor();
  assert(!await $('#chartEnter').isVisible(), 'The current core view should not be offered twice');
  await use('#chartClose');
  await $('#viewInfoMore:focus').waitFor();
  await use('#viewInfoClose');
  await back(close);
  await checkReturnControl('Previous view', false);
  await back(sky);

  await use('#chartFind');
  await use('#chartPresets [data-row="RGAL:2522"]');
  results.active = await fly('RGAL:2522', 'Active nucleus', '2MRS', 'active', active);
  await back(sky);
  assert.equal(await $('#chartBack').isVisible(), hadBack, 'Every saved view should have been restored');
  await aimed(centre, 'Observable Universe');
  return results;
}
