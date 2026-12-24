// Takes the spoken lines of the first flight into the app: node scripts/pack-flight-voices.mjs FOLDER
// FOLDER holds flight_<step>.mp3 and liste.json with name, file, seconds, lufs and text of each line.
// Writes audio/flight_<step>.mp3, data/flight-voices.json, the entries of audio/manifest.json and the number of recordings in THIRD_PARTY_LICENSES.md.
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path';
const root = join(import.meta.dirname, '..'), audio = join(root, 'audio'), read = path => JSON.parse(readFileSync(path, 'utf8')), own = /^flight_\w+\.mp3$/;
const folder = resolve(process.argv[2]), { lines } = read(join(folder, 'liste.json')), names = new Set(lines.map(line => line.file));
const bad = lines.filter(line => line.file !== `flight_${line.name}.mp3` || !existsSync(join(folder, line.file)) || !(line.seconds > 0) || !Number.isFinite(line.lufs) || !line.text);
if (bad.length || names.size !== lines.length) { console.error('not complete:', bad.map(line => line.name).join(' ') || 'a line stands twice'); process.exit(1); }
const before = readdirSync(audio).filter(file => own.test(file)); for (const file of before) if (!names.has(file)) rmSync(join(audio, file));
for (const { file } of lines) copyFileSync(join(folder, file), join(audio, file));
writeFileSync(join(root, 'data/flight-voices.json'), JSON.stringify(Object.fromEntries(lines.map(({ name, seconds, lufs, text }) => [name, { seconds, lufs, text }])), null, 1) + '\n');
const path = join(audio, 'manifest.json'), manifest = read(path);
manifest.files = [...manifest.files.filter(file => !own.test(file)), ...names];
manifest.durations = Object.fromEntries([...Object.entries(manifest.durations).filter(([file]) => !own.test(file)), ...lines.map(line => [line.file, line.seconds])]);
writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
const rights = join(root, 'THIRD_PARTY_LICENSES.md'); writeFileSync(rights, readFileSync(rights, 'utf8').replace(/^- (\d+) MP3 files \(/m, (_, n) => `- ${n - before.length + lines.length} MP3 files (`));
console.log(lines.length + ' lines');
