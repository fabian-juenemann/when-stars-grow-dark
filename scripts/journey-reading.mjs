// Start on a fresh page at the gate. Screenshots are optional.
// The expected observations below are independent catalogue fixtures.
import assert from 'node:assert/strict';

export async function readingJourney(page, shot) {
  const $ = selector => page.locator(selector);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const text = async selector => (await $(selector).textContent()).trim();
  const use = async target => {
    const node = typeof target === 'string' ? $(target) : target;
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
  await use('#endFlight');
  await use('#btnExploreStars');
  await $('#starIndex[open]').waitFor();
  assert.equal(await text('#starCount'), '1,915 sources');
  const firstPage = await ids();
  await use('#starResults .index-next');
  const secondPage = await ids();
  assert.ok(secondPage.length > 0 && secondPage.every(id => !firstPage.includes(id)), 'Show more repeated a source');
  await use('#starResults .index-previous');
  assert.deepEqual(await ids(), firstPage, 'Returning to page one changed its order');

  const film = ['2198108637988867072','2036041311249996160','5300890113229345280'];
  await use('#starIndex [data-stars="story"]');
  assert.deepEqual(await ids(), film, 'The film needs its three stars in scene order');
  assert.equal(await text('#starCount'), '3 sources');
  const series = await $('#starResults .index-film svg[data-visits]').evaluateAll(nodes => nodes.map(n => Number(n.dataset.visits)));
  assert.deepEqual(series, [93,130,95], 'Each film preview should show the measured visits');
  await shot?.('reading-film-stars');
  await use($('#starResults .index-open').first());
  await openStudy(film[0]);
  assert.ok(await $('#watchCase').isVisible(), 'A film star needs a route back to its scene');
  const intro = await text('#caseIntro');
  assert.match(intro, /just over half the usual light/i);
  assert.match(intro, /four hours later.*brighter.*below its usual level/i);
  await $('#exploreHint[data-lesson="star"]:not([hidden])').waitFor();
  assert.ok(await $('#readCase').isVisible(), 'The study tip must keep How we know available');
  assert.equal(await $('#caseDrawer').getByRole('button', { name: /^How we know(?:\s*\u203a)?$/ }).count(), 1);
  await use('#readCase');
  await focused('#readingClose');
  assert.equal(await text('#readingIntro'), intro);
  assert.equal(await text('#readingTitle'), await text('#caseName'));
  assert.equal(await $('#readingSections details[open]').count(), 0, 'Longer explanations should start folded');
  const section = $('#readingSections details').first();
  await use(section.locator('summary'));
  assert.match(await section.locator('summary').textContent(), /2 of 93 Gaia visits/);
  assert.match(await section.locator('p').textContent(), /1929\.377.*0\.5279/);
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
  assert.equal(data['Epochs / marked'], '93 / 2');
  assert.match(data['Parallax (raw)'], /mas$/);
  assert.match(data['RA / Dec (J2017.5)'], /329\.09796.*55\.54133/);
  await $('#caseDiagGrid').scrollIntoViewIfNeeded();
  await shot?.('reading-data');
  await use('#btnTabStory');
  assert.equal(await $('#btnTabStory').getAttribute('aria-selected'), 'true');
  assert.ok((await text('#caseSummary')).length > 20);

  await low('14 Apr 2015 · day 1929.377', '0.5279 ± 0.0016×');
  assert.match(await text('#faintestGaps'), /43\.5 days earlier and 4 h 13 min later/);
  assert.match(await text('#faintestCaution'), /cannot tell us how long/);
  await $('#lcFluxReadout').filter({hasText:'-47%'}).waitFor({state:'attached'});
  await shot?.('reading-faintest');
  await use('#compareCurve');
  const checkFirst = () => measurement('2015-04-14 · d1929.377', '0.5279 ± 0.0016×');
  await checkFirst();
  assert.match(await text('#colourValues'), /Blue .*0\.518.*Red .*0\.535/);
  await $('#exampleModel').selectOption('eclipsing-binary');
  await $('#modelValue').filter({hasText:/≈\s*[\d.]+×/}).waitFor();
  await checkFirst();
  assert.match(await text('#comparisonNote'), /for illustration.*not been fitted/);
  await $('#comparisonDetail').scrollIntoViewIfNeeded();
  await shot?.('reading-model');
  await use('#laterVisit');
  await measurement('2015-04-14 · d1929.553', '0.6898 ± 0.0018×');
  await use('#earlierVisit');
  await checkFirst();
  await use('#btnNextCase');
  await openStudy(film[1]);
  await low('10 Mar 2017 · day 2625.825', '0.9658 ± 0.0012×');
  await use('#btnNextCase');
  await openStudy(film[2]);
  await low('8 Jul 2017 · day 2745.133', '0.9108 ± 0.0007×');
  await results(film[2]);
  assert.deepEqual(await ids(), film);
  assert.equal(await $('#starIndex [data-stars="story"]').getAttribute('aria-pressed'), 'true');

  await use('#starIndex [data-stars="any"]');
  await $('#starChange').selectOption('repeated-dips');
  assert.equal(await text('#starCount'), '157 sources', 'Incorrect count for repeated dips');
  const search = $('#starIndexSearch');
  const find = async id => {
    await search.fill('Gaia DR4 ' + id);
    assert.deepEqual(await ids(), [id]);
    await use('#starResults .index-open');
    await openStudy(id);
    assert.equal(await $('#watchCase').isVisible(), false, 'A catalogue source has no film scene');
  };
  // Two visits share a rounded time. The lower value is the second row.
  const repeated = '4731732523310566144';
  await find(repeated);
  await low('23 Mar 2019 · day 3368.286 · visit 70', '0.9662×');
  await use('#compareCurve');
  await measurement('2019-03-23 · visit 70', '0.966×');
  await use('#earlierVisit');
  await measurement('2019-03-23 · visit 69', '0.973×');
  await use('#laterVisit');
  await measurement('2019-03-23 · visit 70', '0.966×');
  await results(repeated);
  assert.equal(await search.inputValue(), 'Gaia DR4 ' + repeated);
  assert.equal(await $('#starChange').inputValue(), 'repeated-dips');
  const flagged = '4369980106714677120';
  await find(flagged);
  await low('16 Sep 2016 · day 2450.549', '0.9736×', 'Low point');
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
  assert.equal(await text('#starCount'), '1,915 sources');
  assert.equal(await text('#starResults .index-recent strong'), 'Gaia DR4 ' + flagged);
  if (touch) await use('#closeStarIndex');
  else await page.keyboard.press('Escape');
  await $('#starIndex').waitFor({state:'hidden'});
  assert.equal(await $('body.in-free').count(), 1, 'Closing the results should keep Explore open');
  return {touch, film, repeated, flagged};
}
