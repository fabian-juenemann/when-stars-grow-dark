// Takes the recordings of the finds into the app: node scripts/pack-star-voices.mjs FOLDER
// FOLDER holds <source_id>.mp3 and liste.json with find, source_id, seconds, lufs, text and sentences (start, end, text).
// Writes audio/star_<source_id>.mp3, data/star-voices.json, the entries of audio/manifest.json and the number of recordings in THIRD_PARTY_LICENSES.md. Recordings that are no longer in the list go.
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path';
const root = join(import.meta.dirname, '..'), read = path => JSON.parse(readFileSync(path, 'utf8'));

/** What is wrong with a list, in words. Empty when it can go in. */
export function faults(list, stars, has = () => true) {
  const finds = new Map(stars.filter(s => s.is_showcase).map(s => [String(s.source_id), s])), seen = new Set(), bad = [];
  for (const s of list) {
    const say = what => bad.push(`${s.source_id}: ${what}`), star = finds.get(s.source_id);
    if (seen.has(s.source_id)) say('twice in the list'); seen.add(s.source_id);
    if (!star) { say('no find of the app'); continue; }
    if (s.find !== star.showcase_index) say(`is find ${star.showcase_index}, not ${s.find}`);
    if (!has(s.source_id + '.mp3')) say('no recording');
    if (!Number.isFinite(s.lufs)) say('no loudness');
    if (s.sentences.map(x => x.text).join(' ') !== s.text) say('the sentences are not the text');
    if (/[\u2014\u2013[\]]/.test(s.text)) say('a dash or a stage direction in the text');
    let last = 0; for (const x of s.sentences) { if (!(x.start >= last && x.end > x.start && x.end <= s.seconds)) say('times out of order at: ' + x.text); last = x.end; }
  }
  return bad;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const folder = resolve(process.argv[2]), list = read(join(folder, 'liste.json')).stars, bad = faults(list, read(join(root, 'data/walkable_1914_public.json')).stars, name => existsSync(join(folder, name)));
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  const audio = join(root, 'audio'), name = s => `star_${s.source_id}.mp3`, names = new Set(list.map(name)), own = /^star_\d+\.mp3$/;
  const before = readdirSync(audio).filter(file => own.test(file)); for (const file of before) if (!names.has(file)) rmSync(join(audio, file));
  for (const s of list) copyFileSync(join(folder, s.source_id + '.mp3'), join(audio, name(s)));
  list.sort((a, b) => a.find - b.find);
  writeFileSync(join(root, 'data/star-voices.json'), JSON.stringify({ stars: Object.fromEntries(list.map(s => [s.source_id, { seconds: s.seconds, lufs: s.lufs, lines: s.sentences.map(x => [x.start, x.end, x.text]) }])) }));
  const path = join(audio, 'manifest.json'), manifest = read(path), rest = entries => entries.filter(([file]) => !own.test(file));
  manifest.files = [...manifest.files.filter(file => !own.test(file)), ...names]; manifest.durations = Object.fromEntries([...rest(Object.entries(manifest.durations)), ...list.map(s => [name(s), s.seconds])]);
  writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
  const rights = join(root, 'THIRD_PARTY_LICENSES.md'); writeFileSync(rights, readFileSync(rights, 'utf8').replace(/^- (\d+) MP3 files \(/m, (_, n) => `- ${n - before.length + list.length} MP3 files (`));
  console.log(`${list.length} recordings, ${Math.round(list.reduce((sum, s) => sum + s.seconds, 0) / 60)} minutes`);
}
