/** The spoken stories of the finds. data/star-voices.json holds one line per sentence: [start, end, words], in seconds. */
export const starCue = (id, told) => ({ id: 'star_' + id, audio: `star_${id}.mp3`, subtitle: told.lines.map(line => line[2]).join(' '), lines: told.lines, lufs: told.lufs });

/** The sentence that is spoken at this second and how far it has come. It stays until the next one begins. */
export function spokenLine(lines, second) {
  let i = 0; while (i + 1 < lines.length && second >= lines[i + 1][0]) i++;
  const [start, end, words] = lines[i];
  return [words, Math.max(0, Math.min(.999, (second - start) / (end - start)))];
}
