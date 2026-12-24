// Seconds in which the camera draws back at the end of the Story, during its last sentence.
export const STORY_TAIL = 2;

// The three pieces of music by the number of the act that they belong to.
const PIECES = { wonder: 0, precision: 2, stellarAwe: 5 };
const actsWithMusic = [70, 194];

// The piece that belongs to a moment. The change starts a little earlier, so that the middle of the crossfade falls on
// the new scene. In the Story the scenes come with the narration, chapters = [[seconds, piece], ...].
export function musicChapter(time, actIndex, edition = 'story', rate = 1, lead = 4.5, chapters = null) {
  if (edition === 'story' && chapters?.length) return PIECES[chapters.findLast(([start], i) => !i || time + lead * rate >= start)[1]];
  if (time >= 194 || actIndex >= 5) return Math.max(5, actIndex);
  const target = time >= 70 ? 1 : 0;
  return time + lead < actsWithMusic[target] ? actIndex : target ? 5 : 2;
}
