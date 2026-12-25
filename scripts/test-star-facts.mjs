// The lines in the panel of a star: plain words, no date in the past, nothing said without an answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { firstCause, nextDimming, passesInFront, reportWords, rhythm, reportedBefore, starFacts } from '../src/star-facts.js';

const now = Date.parse('2027-01-10T00:00:00Z');
test('A period reads in hours or days', () => {
  assert.equal(rhythm(.35), '8.4 hours');
  assert.equal(rhythm(7.77), '7.8 days');
  assert.equal(rhythm(1234.4), '1,234 days');
  for (const none of [null, undefined, 0, -3, NaN, Infinity]) assert.equal(rhythm(none), '');
});
test('The next dimming is never in the past', () => {
  assert.equal(nextDimming('2027-06-09T12:00:00Z', 400.4, now), '9 June 2027');
  assert.equal(nextDimming('2027-01-01T00:00:00Z', 10, now), '11 January 2027');
  assert.equal(nextDimming('2027-01-01T00:00:00Z', null, now), '');
  assert.equal(nextDimming(null, 10, now), '');
  for (const days of [Infinity, 1e300, NaN]) assert.equal(nextDimming('2027-01-01T00:00:00Z', days, now), '');
});
test('A star says what it probably is and how sure that is', () => {
  const star = { plain_en: 'x', event_sign: 'dip', cause_kind: 'dust', cause_confidence: 'high', period_d: 400.4, next_dimming_utc: '2027-06-09T12:00:00Z', telescopes: 'Gaia, ASAS-SN, ZTF' };
  assert.deepEqual(starFacts(star, now), [['Likely', 'Dust in front of the star'], ['Full period', '400 days'], ['Next dimming', '9 June 2027'], ['Seen by', 'Gaia, ASAS-SN and ZTF']]);
  assert.deepEqual(starFacts({ ...star, telescopes: ['Gaia', 'ZTF'] }, now).at(-1), ['Seen by', 'Gaia and ZTF']);
  assert.deepEqual(starFacts({ ...star, telescopes: 'Gaia,ZTF' }, now).at(-1), ['Seen by', 'Gaia and ZTF']);
  // What the report leaves open stays open. What it does not rate gets no rating. The panel speaks in plain words only.
  assert.deepEqual(starFacts({ plain_en: 'x', event_sign: 'brightening', telescopes: 'Gaia', cause_kind: 'undecided', cause_confidence: 'low', cause_en: 'Dust or spots' }, now), [['Still open', 'No explanation has won yet'], ['Seen by', 'Gaia']]);
  assert.deepEqual(starFacts({ plain_en: 'x', cause_kind: 'other', cause_confidence: 'moderate', cause_en: 'A lens of gravity' }, now), [['Possible', 'A rarer cause, described above']]);
  assert.deepEqual(starFacts({ plain_en: 'x', cause_kind: 'dust', cause_confidence: 'not stated' }, now), [['Suggested cause', 'Dust in front of the star']]);
  assert.deepEqual(starFacts({ plain_en: 'x', cause_kind: 'toString', cause_confidence: 'constructor' }, now), []);
  // The other ideas go by the plain names of their pictures. The doubt comes from the card. The sentences of the report wait under Data.
  const both = { plain_en: 'x', cause_kind: 'dust', cause_confidence: 'high', second_en: 'Photospheric inhomogeneities', doubt_en: 'No W2 excess', competing_models: [{ id: 'a', label_en: 'Dust in front', basis: 'main' }, { id: 'b', label_en: 'Dark spots', basis: 'second' }, { id: 'c', label_en: 'Two stars', basis: 'second' }], period_d: 9, period_status: 'possible', next_dimming_utc: '2027-06-09T12:00:00Z', next_quality: 'wide' };
  assert.deepEqual(starFacts(both, now), [['Likely', 'Dust in front of the star'], ['Could also be', 'Dark spots or two stars'], ['Full period', 'Perhaps 9 days'], ['Next dimming', 'Around 9 June 2027']]);
  assert.equal(starFacts({ ...both, find: { what_speaks_against: 'Only seen once' } }, now)[2][1], 'Only seen once');
  assert.equal(starFacts({ ...both, next_note: 'very shallow by now' }, now).at(-1)[1], 'Around 9 June 2027, very shallow by now');
  assert.deepEqual(reportWords({ ...both, found_en: 'An extinction event' }), [['Finding', 'An extinction event'], ['Second idea', 'Photospheric inhomogeneities'], ['Weakest point', 'No W2 excess']]);
  assert.deepEqual(reportWords({ found_en: 'An older text' }), [], 'a star without a report has no such block');
  // Who had it first comes right after the cause. Without a word about it there is no line, and nobody is called first.
  const early = 'Another team reported this rhythm on 1 May 2020 (A and B).';
  assert.deepEqual(starFacts({ ...both, first_en: early }, now)[1], ['Reported before?', early]);
  assert.deepEqual(reportedBefore({ first_en: early, measured: [['Depth', '3 percent', 'ZTF'], ['Known before', 'A pair', 'doi'], ['New from this study', 'A third star', '']] }), { answer: early, known_before: 'A pair', source: 'doi', new_from_this_study: 'A third star' });
  assert.deepEqual(starFacts({ ...both, less_certain: true }, now)[1], ['Less certain', 'This story rests on weaker evidence than the others']);
  assert.equal(reportedBefore({ measured: [] }), null);
  assert.ok(!starFacts({ ...both, first_en: '' }, now).some(([name]) => name === 'Reported before?'));
  // A star without a report keeps its panel.
  assert.deepEqual(starFacts({ event_sign: 'dip', period_d: 3 }, now), []);
  assert.deepEqual(starFacts({ period_d: 3, find: { what_speaks_against: 'Only seen once' } }, now), [['Speaks against it', 'Only seen once']]);
});
test('A dark body is drawn only where the report names one that passes in front', () => {
  for (const cause_kind of ['eclipsing', 'dust', 'small body', undefined, null, '']) assert.equal(passesInFront({ cause_kind }), true);
  for (const cause_kind of ['spots', 'gas disc', 'measurement', 'pulsation', 'outburst', 'undecided', 'other']) assert.equal(passesInFront({ cause_kind }), false);
});
test('A star with a report opens on its first cause, and only a real one', () => {
  const star = { plain_en: 'x', stageType: 'single-dip', competing_models: [{ id: 'artefact-epsl' }, { id: 'dust-ring' }, { id: 'triple-system' }] };
  assert.equal(firstCause(star), 'dust-ring');
  assert.equal(firstCause({ ...star, cause_kind: 'other', competing_models: [] }), null, 'a rare cause has no picture unless the star files name one');
  for (const other of [{ plain_en: '' }, { cause_kind: 'undecided' }, { is_artefact: true }, { stageType: 'known-eclipsing-binary' }, { dr4_special_tables: 'vari_agn' }, { competing_models: [] }, { competing_models: undefined }]) assert.equal(firstCause({ ...star, ...other }), null);
});
