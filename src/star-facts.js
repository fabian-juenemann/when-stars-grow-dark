// The few lines about a star of the study that a visitor wants first: what it probably is, what else it could be, what
// speaks against it, its rhythm, when it fades next and who saw it. They stand in the panel of the star. Every line comes
// from the table of the study. A line without an answer is left out.
import { isActiveNucleus } from './stellar-surface.js';

const SURE = { 'very high': 'Very likely', high: 'Likely', moderate: 'Possible', low: 'Only a guess' };
const CAUSE = {
  eclipsing: 'Stars that pass in front of each other', spots: 'Dark spots on a turning star', dust: 'Dust in front of the star',
  'gas disc': 'A disc of gas around the star', measurement: 'An error in the measurement', pulsation: 'A star that swells and shrinks',
  outburst: 'An outburst of light', 'small body': 'A small body in front of the star'
};
const DAY = 86400000, own = (list, key) => Object.hasOwn(list, key) ? list[key] : '', time = days => Number.isFinite(days) && days > 0;

/** A period in days, in the unit that is easiest to picture. */
export function rhythm(days) {
  if (!time(days)) return '';
  if (days < 2) return `${+(days * 24).toFixed(1)} hours`;
  return `${days < 100 ? +days.toFixed(1) : Math.round(days).toLocaleString('en-GB')} days`;
}

/** The first dimming after `now`. A date that has passed moves on by whole periods. '' without a date or a period to go on with. */
export function nextDimming(date, days, now = Date.now()) {
  let at = Date.parse(date);
  if (!Number.isFinite(at)) return '';
  if (at < now) { if (!time(days)) return ''; at += Math.ceil((now - at) / (days * DAY)) * days * DAY; }
  // A calendar ends some 270,000 years from now.
  return Number.isFinite(new Date(at).getTime()) ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
}

/** What the report says about the cause, with how sure it is, in words that need no training. The words of the report itself stand under Data. */
function cause(star) {
  const words = own(CAUSE, star.cause_kind) || (star.cause_kind !== 'other' ? '' : star.competing_models?.[0]?.id === 'microlensing' ? 'Gravity that magnifies its light like a lens' : 'A rarer cause, described above');
  if (star.cause_kind === 'undecided') return ['Still open', 'No explanation has won yet'];
  return [own(SURE, star.cause_confidence) || 'Suggested cause', words];
}

/** The other ideas that the report names, by the plain names of their pictures. */
const others = star => (star.competing_models || []).filter(model => model.basis === 'second' && model.label_en).map((model, i) => i ? model.label_en[0].toLowerCase() + model.label_en.slice(1) : model.label_en).join(' or ');

/** [name, words] for each part of the report in its own technical words. They stand under Data, for whoever wants to go deeper. */
export const reportWords = star => star?.plain_en ? [
  ['Finding', star.found_en], ['Most likely cause', star.cause_en], ['Second idea', star.second_en], ['Weakest point', star.doubt_en], ['Next step', star.next_en]
].filter(([, words]) => words) : [];

/** [name, words] for each line, in the order of the panel. */
export function starFacts(star, now) {
  // A card without a report still says what speaks against its idea.
  if (!star?.plain_en) return star?.find?.what_speaks_against ? [['Speaks against it', star.find.what_speaks_against]] : [];
  const bright = star.event_sign === 'brightening', seen = (Array.isArray(star.telescopes) ? star.telescopes : String(star.telescopes || '').split(',')).map(name => name.trim()).filter(Boolean);
  // Behind a fault of the measurement there is no rhythm of this star. A period in such a report belongs to a neighbour or to the fault.
  const fault = star.cause_kind === 'measurement', beat = fault ? '' : rhythm(star.period_d), next = fault ? '' : nextDimming(star.next_dimming_utc, star.period_d, now);
  return [
    cause(star),
    ['Less certain', star.less_certain && 'This story rests on weaker evidence than the others'],
    // If somebody else had this star first, that is said here and not only in the small print.
    ['Reported before?', star.first_en],
    ['Could also be', others(star)],
    ['Speaks against it', star.find?.what_speaks_against],
    // One round of a pair often brings two dimmings, so this is not the time between them.
    ['Full period', beat && star.period_status === 'possible' ? 'Perhaps ' + beat : beat],
    [bright ? 'Next brightening' : 'Next dimming', next && (star.next_quality === 'wide' ? 'Around ' : '') + next + (star.next_note ? ', ' + star.next_note : '')],
    ['Seen by', seen.length > 1 ? seen.slice(0, -1).join(', ') + ' and ' + seen.at(-1) : seen[0]]
  ].filter(([, words]) => words);
}
/** Does the report name something that passes in front of the star? Spots, a pulse, a gas disc, an outburst or a fault of the measurement do not,
 * and an open cause names nothing. Stars without a report keep the plain reading of a dip. */
export const passesInFront = star => !star?.cause_kind || ['eclipsing', 'dust', 'small body'].includes(star.cause_kind);
/** Was the star reported before, by whom, and what does this study add? For the file that a visitor can save. */
export function reportedBefore(star) {
  const row = title => star?.measured?.find(([name]) => name === title), known = row('Known before');
  return known || star?.first_en ? { answer: star.first_en || null, known_before: known?.[1] || null, source: known?.[2] || null, new_from_this_study: row('New from this study')?.[1] || null } : null;
}
/** Whose words the lines are. It stands under them on every star that has them. */
export const REPORT_NOTE = 'From a report by an AI model. No astronomer has checked it.';

/** The picture that a star with a report opens with: its most likely cause. Nothing for a fault of the measurement, the core of a galaxy or a star kept for reference,
 * and nothing where the cause is open. A rare cause has one only where the star files name it. */
export const firstCause = star => !star.plain_en || star.is_artefact || ['undecided', 'measurement'].includes(star.cause_kind) || isActiveNucleus(star) || String(star.stageType || '').startsWith('known-') ? null
  : star.competing_models?.find(model => model.id && model.id !== 'artefact-epsl')?.id ?? null;

/** Do the loaded stars carry reports of their own? Then the filters, the tour and the narration of the first catalogue do not belong to them. */
export const hasReports = stars => stars.some(s => s.plain_en);

/** The stars of the film with the start of their scene. The film names them by their Gaia number, so they need no place among the finds. */
export const filmRows = (narration, stars) => !hasReports(stars) ? [] : (narration.storyStars || []).flatMap(({ source_id, scene }) =>
  stars.some(s => s.source_id === source_id) ? [{ source_id, start: narration.scenes[scene - 1] }] : []);

// A disc of gas can also add light. Then the model grows brighter instead of fainter.
export const gasAddsLight = c => (c?.event_sign === '+' || c?.event_sign === 'brightening') && (c.stageType === 'be-star-envelope' || c.stageType === 'known-emission-star');
