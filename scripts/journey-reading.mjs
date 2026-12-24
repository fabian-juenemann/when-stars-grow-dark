// Start on a fresh page at the gate. Screenshots are optional.
// The expected observations below are independent catalogue fixtures.
import assert from 'node:assert/strict';
import { inFlight, press } from './quiet-edges.mjs';

export async function readingJourney(page, shot) {
  const $ = selector => page.locator(selector);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const text = async selector => (await $(selector).textContent()).trim();
  const use = target => typeof target === 'string' ? press(page, target, css => hit($(css))) : hit(target);
  const hit = async node => {
    await node.waitFor();
    // A clipped control can be behind the sticky header of the study sheet.
    await node.evaluate(el => {
      if (el.closest('.drawer-scroll')) el.scrollIntoView({block:'center', behavior:'instant'});
    });
    if (touch) await node.tap();
    else await node.click();
  };
  const focused = async selector => {
    await $(selector + ':focus').waitFor();
    assert.equal(await $(selector).evaluate(n => n === document.activeElement), true, 'Focus should return to ' + selector);
  };
  const ids = () => $('#starResults .index-row').evaluateAll(rows => rows.map(row => row.dataset.id));
  const openStudy = async id => {
    await $('#caseDrawer:not([hidden]) #casePubId').filter({hasText:id}).waitFor({state:'attached'});
    await $('#faintestVisit').waitFor();
    assert.equal(await text('#casePubId'), 'Gaia DR4 ' + id, 'Incorrect public source ID');
    assert.equal(await $('#starIndex').isVisible(), false, 'The results should close on arrival');
    assert.equal(await $('#faintestVisit').getAttribute('aria-expanded'), 'false', 'Previous reading still open');
    assert.equal(await $('#compareCurve').getAttribute('aria-expanded'), 'false', 'Previous comparison still open');
    assert.doesNotMatch(await text('#lcCaption'), /loading/i, 'Complete Gaia measurements required');
  };
  const low = async (date, value, label = 'Faintest point') => {
    assert.equal(await text('#faintestVisit'), label);
    await use('#faintestVisit');
    await $('#faintestDetail').waitFor();
    assert.equal(await $('#faintestVisit').getAttribute('aria-expanded'), 'true');
    assert.equal(await text('#faintestDate'), date, 'Wrong Gaia date or observation number');
    assert.equal(await text('#faintestValue'), value, 'Expected one original Gaia measurement and its own uncertainty');
    assert.match(await text('#faintestSummary'), /below the reference level/);
    assert.ok((await text('#faintestGaps')).length > 20);
    assert.ok((await text('#faintestCaution')).length > 20);
  };
  const measurement = async (date, value) => {
    await $('#comparisonDetail').waitFor();
    assert.equal(await $('#faintestVisit').getAttribute('aria-expanded'), 'false');
    assert.equal(await text('#comparisonDate'), date, 'Changing the illustration must preserve the observation');
    assert.equal(await text('#measuredValue'), value, 'The model must not replace the measured flux');
  };
  const results = async id => {
    await use('#caseCounter');
    await $('#starIndex[open]').waitFor();
    await focused('#starResults .index-open[aria-current="true"]');
    assert.equal(await $('#starResults .index-selected').getAttribute('data-id'), id);
  };

  await use('#btnStartExplore');
  await page.waitForFunction(() => document.body.classList.contains('in-free'));
  await inFlight(page);
  await use('#btnExploreStars');
  await $('#starIndex[open]').waitFor();
  assert.equal(await text('#starCount'), '2,648 sources');
  const firstPage = await ids();
  await use('#starResults .index-next');
  const secondPage = await ids();
  assert.ok(secondPage.length > 0 && secondPage.every(id => !firstPage.includes(id)), 'Show more repeated a source');
  await use('#starResults .index-previous');
  assert.deepEqual(await ids(), firstPage, 'Returning to page one changed its order');

  const film = ['422386638882662144', '1856281944758569344', '1872351964339629184', '4659984132576444800'];
  await use('#starIndex [data-stars="story"]');
  assert.deepEqual(await ids(), film, 'The film needs its four stars in scene order');
  assert.equal(await text('#starCount'), '4 sources');
  const series = await $('#starResults .index-film svg[data-visits]').evaluateAll(nodes => nodes.map(n => Number(n.dataset.visits)));
  assert.deepEqual(series, [126, 111, 122, 129], 'Each film preview should show the measured visits');
  await shot?.('reading-film-stars');
  await use($('#starResults .index-open').first());
  await openStudy(film[0]);
  assert.ok(await $('#watchCase').isVisible(), 'A film star needs a route back to its scene');
  const intro = await text('#caseIntro');
  assert.match(intro, /four stars/i, 'The report of the study speaks here');
  assert.ok(await $('#readCase').isVisible(), 'How we know must stay available');
  assert.equal(await $('#exploreHint').isVisible(), false, 'No tip without being asked');
  assert.equal(await $('#caseDrawer').getByRole('button', { name: /^How we know(?:\s*\u203a)?$/ }).count(), 1);
  await use('#readCase');
  await focused('#readingClose');
  assert.equal(await text('#readingIntro'), intro);
  assert.equal(await text('#readingTitle'), await text('#caseName'));
  assert.equal(await $('#readingSections details[open]').count(), 0, 'Longer explanations should start folded');
  const section = $('#readingSections details').first();
  await use(section.locator('summary'));
  assert.match(await section.locator('summary').textContent(), /6 of 126 Gaia visits/);
  assert.match(await section.locator('p').textContent(), /2852\.11.*0\.698/);
  await shot?.('reading-how-we-know');
  await use('#readingSources summary');
  await $('#readingSources button').first().waitFor();
  assert.ok(await $('#readingSources button').count() >= 2, 'Expected the study and a measurement reference');
  assert.equal(await $('#readingSources a').count(), 0, 'Reading the source list should not open any links');
  if (touch) {
    const box = await $('#readingDialog').boundingBox();
    assert.ok(box.y > 4 || box.x > 4, 'No accessible backdrop beside the reading');
    if (box.y > 4) await page.touchscreen.tap(Math.round(box.x + box.width/2), Math.floor(box.y/2));
    else await page.touchscreen.tap(Math.floor(box.x/2), Math.round(box.y + box.height/2));
  } else await page.keyboard.press('Escape');
  await $('#readingDialog').waitFor({state:'hidden'});
  await focused('#readCase');
  assert.equal(await text('#casePubId'), 'Gaia DR4 ' + film[0], 'Closing the explanation must leave the star open');

  await use('#btnTabData');
  assert.equal(await $('#btnTabData').getAttribute('aria-selected'), 'true');
  await $('#casePaneData').waitFor();
  assert.equal(await text('#caseDataId'), 'Gaia DR4 ' + film[0]);
  const data = await $('#caseDiagGrid .sg-item').evaluateAll(rows => Object.fromEntries(rows.map(row =>
    [row.querySelector('.sg-lbl').textContent, row.querySelector('.sg-val').textContent])));
  assert.equal(data['Epochs / marked'], '126 / 6');
  assert.equal('Parallax (raw)' in data, false, 'Release 2.0 gives no parallax, so none may be shown');
  assert.match(data['RA / Dec (J2017.5)'], /3\.23896.*57\.27590/);
  await $('#caseDiagGrid').scrollIntoViewIfNeeded();
  await shot?.('reading-data');
  await use('#btnTabStory');
  assert.equal(await $('#btnTabStory').getAttribute('aria-selected'), 'true');
  assert.ok((await text('#caseSummary')).length > 20);

  await low('23 Oct 2017 · day 2852.112', '0.6989×');
  assert.match(await text('#faintestGaps'), /4 h 14 min earlier and 1 h 47 min later/);
  assert.match(await text('#faintestCaution'), /cannot tell us how long/);
  await $('#lcFluxReadout').filter({hasText:'-30%'}).waitFor({state:'attached'});
  await shot?.('reading-faintest');
  await use('#compareCurve');
  const checkFirst = () => measurement('2017-10-23 · d2852.112', '0.699×');
  await checkFirst();
  assert.match(await text('#colourValues'), /Blue .*0\.699.*Red .*0\.696/);
  await $('#exampleModel').selectOption('eclipsing-binary');
  await $('#modelValue').filter({hasText:/≈\s*[\d.]+×/}).waitFor();
  await checkFirst();
  assert.match(await text('#comparisonNote'), /for illustration.*not been fitted/);
  await $('#comparisonDetail').scrollIntoViewIfNeeded();
  await shot?.('reading-model');
  await use('#laterVisit');
  await measurement('2017-10-23 · d2852.186', '0.798×');
  await use('#earlierVisit');
  await checkFirst();
  await use('#btnNextCase');
  await openStudy(film[1]);
  await low('15 Jan 2018 · day 2936.038', '0.8249×');
  await use('#btnNextCase');
  await openStudy(film[2]);
  await low('11 Jan 2020 · day 3662.225', '0.8861×');
  await use('#btnNextCase');
  await openStudy(film[3]);
  await low('12 Oct 2017 · day 2841.815', '0.8062×');
  await results(film[3]);
  assert.deepEqual(await ids(), film);
  assert.equal(await $('#starIndex [data-stars="story"]').getAttribute('aria-pressed'), 'true');

  await use('#starIndex [data-stars="any"]');
  await $('#starChange').selectOption('repeated-dips');
  assert.equal(await text('#starCount'), '2,335 sources', 'Incorrect count for repeated dips');
  const search = $('#starIndexSearch');
  const find = async id => {
    await search.fill('Gaia DR4 ' + id);
    assert.deepEqual(await ids(), [id]);
    await use('#starResults .index-open');
    await openStudy(id);
    assert.equal(await $('#watchCase').isVisible(), false, 'A catalogue source has no film scene');
  };
  // Two visits share a rounded time. The lower value is the first row.
  const repeated = '5284077480937415040';
  await find(repeated);
  await low('27 Feb 2017 · day 2614.865 · visit 302', '0.9557×');
  await use('#compareCurve');
  await measurement('2017-02-27 · visit 302', '0.956×');
  await use('#laterVisit');
  await measurement('2017-02-27 · visit 303', '0.956×');
  await use('#earlierVisit');
  await measurement('2017-02-27 · visit 302', '0.956×');
  await results(repeated);
  assert.equal(await search.inputValue(), 'Gaia DR4 ' + repeated);
  assert.equal(await $('#starChange').inputValue(), 'repeated-dips');
  const flagged = '428210786339669632';
  await find(flagged);
  await low('10 Oct 2016 · day 2474.591', '0.5935×', 'Low point');
  assert.match(await text('#faintestCaution'), /lower reading.*overlap/i);
  await shot?.('reading-overlap');
  await use('#btnCloseCase');
  await page.waitForFunction(() => document.body.classList.contains('in-free') && document.querySelector('#caseDrawer').hidden);
  assert.equal(await $('dialog[open]').count(), 0);
  await use('#btnExploreStars');
  await focused('#starResults .index-open[aria-current="true"]');
  assert.equal(await search.inputValue(), 'Gaia DR4 ' + flagged);
  await search.fill('');
  await use('#starIndex [data-stars="any"]');
  assert.equal(await text('#starCount'), '2,648 sources');
  assert.equal(await text('#starResults .index-recent strong'), 'Gaia DR4 ' + flagged);
  if (touch) await use('#closeStarIndex');
  else await page.keyboard.press('Escape');
  await $('#starIndex').waitFor({state:'hidden'});
  assert.equal(await $('body.in-free').count(), 1, 'Closing the results should keep Explore open');
  return {touch, film, repeated, flagged};
}
