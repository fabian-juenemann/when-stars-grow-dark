// Checks the stars of "Judge for yourself" against the data of the study and lists the valid ones for the app.
//   node scripts/judge-entries.mjs             say what is missing, change nothing
//   node scripts/judge-entries.mjs --write     also renew the list in scripts/first-catalogue/manifest.json and the table in JUDGE-FOR-YOURSELF.md
//   node scripts/judge-entries.mjs --file=X    check one more entry from a file of its own
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MEDIAN_DAYS, median } from '../src/judge-chart.js';
import { sameRelease } from '../src/judge-data.js';
import { firstData } from './first-catalogue.mjs'; // the puzzles are about stars of the first release

const root = new URL('../', import.meta.url);
export const FILE = 'judge-for-yourself.json';
const DOC = 'JUDGE-FOR-YOURSELF.md', MARKS = ['<!-- sentences -->', '<!-- end -->'];
const ANSWERS = ['dust', 'companion', 'star', 'open'];
const ok = Number.isFinite;

export function readStudy() {
  const files = new Map();
  const file = name => {
    if (!/^[\w-]+\.json$/.test(name)) throw Error('Not a data file: ' + name);
    if (!files.has(name)) files.set(name, JSON.parse(readFileSync(firstData(name), 'utf8')));
    return files.get(name);
  };
  return { file };
}

/** The record of one star in a data file, however that file is arranged. Without a star, the file itself. */
function recordOf(data, id) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.stars) ? data.stars : null;
  return list ? list.find(row => String(row.source_id) === id) : data?.stars?.[id] ?? data?.[id];
}
function follow(value, path) {
  for (const part of path.match(/[^.[\]]+/g) ?? []) {
    if (value == null) return undefined;
    value = Array.isArray(value) && !/^\d+$/.test(part) ? value.find(row => row?.id === part) : value[part];
  }
  return value;
}

/** Shares of light that are missing, and the usual scatter. Everything relative to the usual level of the star. */
export function measure(curve) {
  const band = { G: curve.flux_g, BP: curve.flux_bp, RP: curve.flux_rp };
  const marked = curve.t_day.map((_, i) => i).filter(i => curve.marked?.[i]);
  const calm = curve.t_day.map((_, i) => i).filter(i => !curve.marked?.[i]);
  const loss = (name, where) => {
    const list = band[name];
    if (where === 'marked') return 1 - median(marked.map(i => list[i]));
    if (where === 'lowest') return 1 - Math.min(...list.filter(ok));
    const day = +where.match(/^day (\d+)$/)?.[1];
    if (!ok(day)) return NaN;
    return 1 - list[curve.t_day.reduce((best, t, i) => ok(list[i]) && (best < 0 || Math.abs(t - day) < Math.abs(curve.t_day[best] - day)) ? i : best, -1)];
  };
  const scatter = name => {
    const list = calm.map(i => band[name][i]).filter(ok), mid = median(list);
    return median(list.map(v => Math.abs(v - mid)));
  };
  return { loss, scatter, marked: marked.length, visits: curve.t_day.length,
    colours: Math.min(...['BP', 'RP'].map(name => marked.filter(i => ok(band[name][i])).length)) };
}
/** A value worked out for the view. The names are explained in JUDGE-FOR-YOURSELF.md. */
export function computed(name, values) {
  if (name === 'usual level') return 100;
  if (name === 'days of a median') return MEDIAN_DAYS;
  if (!values) return undefined;
  if (name === 'spread of the colours') return Math.min(values.scatter('BP'), values.scatter('RP')) > values.scatter('G');
  const [, band, where] = name.match(/^loss of (G|BP|RP), (.+)$/) ?? [];
  const share = band ? Math.round(values.loss(band, where) * 100) : NaN;
  return ok(share) ? share : undefined;
}

const numbers = text => (text.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []);
const holds = (text, number) => numbers(text).some(found => +found === +number);
const BANNED = [
  [/\u2014/, 'holds the long dash U+2014'],
  [/\b(?:I|me|my|mine|we|us|our|ours)\b/i, 'speaks in the first person'],
  [/\bdiscover|\bunchecked\b|\bcertified\b/i, 'holds a word the build does not accept (say "candidate")'],
  [/\balien|extraterrestrial|civili[sz]ation|megastructure|\bintelligen/i, 'speaks of life elsewhere'],
  [/\b(?:correct|wrong|well done|congratulations|score)\b/i, 'judges the visitor']
];
function wording(text, say) {
  if (typeof text !== 'string' || !text.trim()) return say('a text is empty');
  for (const [pattern, what] of BANNED) if (pattern.test(text)) say(`"${text}" ${what}`);
}

/** Every sentence needs a source that exists, and every number in it has to stand there. */
function sentences(list, where, { id, study, values }, say) {
  if (!Array.isArray(list) || !list.length) return say(`${where}: no sentence`);
  for (const line of list) {
    const tell = what => say(`${where}: ${what}`);
    wording(line?.text, tell);
    if (typeof line?.text !== 'string') continue;
    if (!Array.isArray(line.from) || !line.from.length) { tell(`"${line.text}" names no source`); continue; }
    const read = [], worked = [];
    for (const source of line.from) {
      const [, name, rest] = String(source).match(/^([^:]+): (.+)$/) ?? [];
      if (name === 'computed') {
        const value = computed(rest, values);
        if (value === undefined) tell(`the value "${rest}" cannot be worked out`);
        else if (value === false) tell(`"${line.text}" does not hold for these measurements`);
        else if (value !== true) worked.push(value);
        continue;
      }
      const [path, wanted] = (rest ?? '').split(' = ');
      let value;
      try {
        const data = study.file(name);
        value = (id && follow(recordOf(data, id), path)) ?? follow(data, path);
      } catch { tell(`the file of the source "${source}" cannot be read`); continue; }
      if (value == null || value === '') tell(`the study has nothing at "${source}"`);
      else if (wanted !== undefined && String(value) !== wanted) tell(`"${line.text}" needs ${path} = ${wanted}, the study says ${value}`);
      else read.push(typeof value === 'string' ? value : JSON.stringify(value));
    }
    for (const number of numbers(line.text)) {
      if (!worked.includes(+number) && !read.some(text => holds(text, number))) {
        tell(`the number ${number} in "${line.text}" is not in its source${worked.length ? ` (worked out: ${worked.join(', ')})` : ''}`);
      }
    }
  }
}

/** Says in plain words what an entry lacks. An empty list means that the app may show it. */
export function checkEntry(entry, words, study) {
  const problems = [], say = text => problems.push(text), id = entry?.gaia;
  if (typeof id !== 'string' || !/^\d{15,20}$/.test(id)) return ['the Gaia number has to be a text of 15 to 20 digits'];
  const manifest = study.file('manifest.json');
  if (!entry.dataset?.name || !sameRelease(entry.dataset.doi, manifest)) {
    say(`written for ${entry.dataset?.name || 'no named version'} (${entry.dataset?.doi || 'no DOI'}), the loaded data are ${manifest.doi}. Read every sentence against the new data, then change "dataset"`);
  }
  const told = recordOf(study.file(manifest.showcaseMetaFile), id), row = recordOf(study.file(manifest.walkableFile), id);
  if (!row) say('the star is not in ' + manifest.walkableFile);
  if (!told) say(`the star has no explanations with reasons, because it is not in ${manifest.showcaseMetaFile}`);
  if (row?.is_artefact) say('the study calls this dip a fault of the measurement');
  if (row && row.event_sign !== 'dip') say('the study does not list a dip for this star');
  const curve = recordOf(study.file(manifest.showcaseLightcurvesFile), id);
  let values = null;
  if (!curve?.t_day?.length) say('there is no light curve in ' + manifest.showcaseLightcurvesFile);
  else {
    values = measure(curve);
    const depth = values.loss('G', 'marked'), usual = values.scatter('G');
    if (values.marked < 3) say(`the study marked only ${values.marked} visits, 3 are needed`);
    else if (!(depth >= .02 && depth >= 4 * usual)) say(`the dip cannot be seen by eye: ${(depth * 100).toFixed(1)}% deep with a usual scatter of ${(usual * 100).toFixed(1)}%`);
    if (values.colours < 3) say('fewer than 3 marked visits have blue and red light');
    if (words.notes?.colours?.length) sentences(words.notes.colours, 'note below the colours', { id, study, values }, say);
  }
  const has = Object.entries(words.telescopes ?? {}).filter(([, t]) => recordOf(study.file(t.file), id)?.pts?.length).map(([key]) => key);
  if (entry.telescope && !has.includes(entry.telescope)) say(`there are no measurements of the telescope "${entry.telescope}" for this star`);
  if (!entry.telescope && has.length) say(`the study has measurements of "${has[0]}" for this star, but the entry says there are none`);

  const context = { id, study, values }, step = (part, where) => {
    wording(part?.title, what => say(`${where}: ${what}`));
    if (numbers(part?.title ?? '').length) say(`${where}: a heading has no source, so it cannot hold a number`);
  };
  for (const key of ['look', 'colour', 'earth', 'study']) {
    step(entry[key], key);
    sentences(entry[key]?.text, key, context, say);
  }
  const ideas = entry.study?.ideas ?? [], models = told?.competing_models ?? [];
  if (ideas.length < 2) say('fewer than 2 explanations');
  if (new Set(ideas.map(idea => idea.model)).size < ideas.length) say('an explanation appears twice');
  for (const idea of ideas) {
    const where = `explanation "${idea.model}"`;
    step(idea, where);
    if (told && !models.some(m => m.id === idea.model)) say(`${where}: the study does not name it for this star`);
    if (idea.answer !== null && !(ANSWERS.includes(idea.answer) && idea.answer !== 'open')) say(`${where}: "answer" has to be dust, companion, star or null`);
    sentences(idea.pro, where + ', for', context, say);
    sentences(idea.con, where + ', against', context, say);
  }
  for (const m of models) if (!ideas.some(idea => idea.model === m.id)) say(`the study also names "${m.id}", the entry leaves it out`);
  sentences(entry.study?.overturn, 'overturn', context, say);
  for (const [answer, list] of Object.entries(entry.study?.notes ?? {})) sentences(list, `note on "${answer}"`, context, say);
  return problems;
}

/** All entries of a file, and the words that every star shares. */
export function checkAll(words, study) {
  const shared = [], say = text => shared.push(text);
  if (words.options?.map(o => o.id).join() !== ANSWERS.join()) say('the four answers have to be ' + ANSWERS.join(', '));
  for (const o of words.options ?? []) { wording(o.title, say); wording(o.text, say); }
  sentences(words.notes?.level, 'note below the chart', { study }, say);
  if (!words.notes?.colours?.length) say('note below the colours: no sentence');
  for (const line of words.notes?.colours ?? []) wording(line.text, say);
  for (const [key, t] of Object.entries(words.telescopes ?? {})) sentences(t.note, `note on "${key}"`, { study }, say);
  const stars = Array.isArray(words.stars) ? words.stars : [];
  const entries = stars.map((entry, i) => ({ gaia: String(entry?.gaia), problems: [
    ...checkEntry(entry, words, study), ...(stars.findIndex(s => s?.gaia === entry?.gaia) < i ? ['the star is in the file twice'] : [])] }));
  return { shared, entries };
}
/** What the manifest holds: the file and the valid stars, each with the number of the Zenodo record it was written for. */
export const indexOf = (words, { shared, entries }) => ({ file: FILE, stars: shared.length ? [] : words.stars
  .filter((_, i) => !entries[i].problems.length).map(entry => ({ gaia: entry.gaia, record: entry.dataset.doi.match(/\d+$/)[0] })) });

/** One line for every sentence with its source, for JUDGE-FOR-YOURSELF.md. */
export function table(words) {
  const rows = [], add = (where, list) => { for (const line of list ?? []) rows.push(`| ${where} | ${line.text} | ${line.from.join('; ')} |`); };
  add('every star, below the chart', words.notes.level);
  add('every star, below the colours', words.notes.colours);
  for (const [key, t] of Object.entries(words.telescopes)) add('telescope ' + key, t.note);
  for (const s of words.stars) {
    for (const key of ['look', 'colour', 'earth', 'study']) add(`${s.gaia}, ${key}`, s[key].text);
    for (const idea of s.study.ideas) { add(`${s.gaia}, ${idea.model}, for`, idea.pro); add(`${s.gaia}, ${idea.model}, against`, idea.con); }
    add(`${s.gaia}, overturn`, s.study.overturn);
    for (const [answer, list] of Object.entries(s.study.notes ?? {})) add(`${s.gaia}, answer "${answer}"`, list);
  }
  return ['| Where | Sentence | Source |', '| --- | --- | --- |', ...rows].join('\n');
}
export const inDocument = (doc, words) => {
  const [from, to] = MARKS.map(mark => doc.indexOf(mark));
  if (from < 0 || to < from) throw Error('The marks for the table are missing in ' + DOC);
  return doc.slice(0, from) + MARKS[0] + '\n' + table(words) + '\n' + doc.slice(to);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = readStudy(), words = study.file(FILE);
  const extra = process.argv.find(a => a.startsWith('--file='))?.slice(7);
  const all = extra ? { ...words, stars: [...words.stars, JSON.parse(readFileSync(extra, 'utf8'))] } : words;
  const result = checkAll(all, study);
  for (const text of result.shared) console.log('Shared words: ' + text);
  for (const { gaia, problems } of result.entries) {
    console.log(`Gaia DR4 ${gaia}: ${problems.length ? 'not shown' : 'valid'}`);
    for (const text of problems) console.log('  - ' + text);
  }
  if (!result.entries.length) console.log('No entries. The app stays silent.');
  if (process.argv.includes('--write')) {
    if (extra) throw Error('Put the entry into data/' + FILE + ' before writing');
    const at = firstData('manifest.json'), doc = new URL(DOC, root);
    writeFileSync(at, JSON.stringify({ ...study.file('manifest.json'), judge: indexOf(words, result) }, null, 2) + '\n');
    writeFileSync(doc, inDocument(readFileSync(doc, 'utf8').replace(/\r/g, ''), words));
    console.log('Written: scripts/first-catalogue/manifest.json and ' + DOC);
  }
  if (result.shared.length || result.entries.some(e => e.problems.length)) process.exitCode = 1;
}
