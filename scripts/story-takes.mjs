import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The inner planets and the new Earth line meet in digital silence. Both
// recordings start on complete mono MPEG frames at 44.1 kHz. Joining them
// before export keeps the first performance intact and needs one player.
// A supplied directory may already contain the complete checked take.
export function readStoryTake(directory, file) {
  const path = join(directory, file);
  if (!existsSync(path)) return null;
  const first = readFileSync(path);
  if (file !== 's02_01_story.mp3' || first.length !== 359026) return first;
  const last = join(directory, 'earth_home.mp3');
  if (!existsSync(last)) throw new Error('Missing the spoken Earth ending');
  return Buffer.concat([first, readFileSync(last)]);
}
