// Times refer to the normal speed of the narrated film.
// These are the Story cue slots and the corresponding audible passage times
// from the Story timing check. The live narrator remains the timing reference.
// [cue, timeline start, timeline end, performance start, performance end]
export const STORY_SPANS=[
  ['s01_01',2.5,11.8,2.567,49.775],
  ['c01_02',12.6,20.4,50.683,58.483],
  ['c01_03',21.2,26.8,59.283,66.083],
  ['s02_01',29.5,42.2,68.8,96.5],
  ['s02_02',45,55.4,99.317,120.464],
  ['s02_03',56.2,62.9,121.317,146.307],
  ['s02_04',63.2,69.6,146.683,176.733],
  ['s02_05',69.6,70,176.733,206.733],
  ['s03_01',70.3,76.5,207.033,220.338],
  ['s03_02',77,89.8,220.9,247.889],
  ['s03_03',90.2,107.6,248.333,274.629],
  ['s04_01',108.5,156.8,275.567,313.7],
  ['s05_01',158.4,184.6,315.3,370.763],
  ['s05_02',185.1,193.5,371.317,388.065],
  ['s06_01',194.2,209.8,388.817,417.642],
  ['s06_02',210.2,225.8,418.083,446.362],
  ['s06_03',226.2,241.8,446.8,473.494],
  ['s07_01',242.4,253.8,474.133,500.233],
  ['c07_02',254.2,261.2,500.683,513.36],
  ['c07_03',261.6,269.6,513.8,541.141]
];
const intervals=new Map(STORY_SPANS.map(row=>[row[0],row]));
export const STORY_END=541.617;
export const STORY_TAIL=3.2;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
// Both the pointer and the keyboard use performance seconds. Interpolate
// between the same knots in either direction, including the narrated
// return above the outer planets. Keep the saved link coordinates intact.
const transport = [[0, 0]];
for (const [, start, end, a, b] of STORY_SPANS) {
  if (transport.at(-1)[0] !== start) transport.push([start, a]);
  transport.push([end, b]);
}
transport.push([270, STORY_END]);

function between(x, column) {
  let a = 0, b = transport.length - 1;
  if (!Number.isFinite(x) || x <= 0) return 0;
  if (x >= transport[b][column]) return transport[b][1 - column];
  while (a + 1 < b) {
    const mid = (a + b) >> 1;
    if (transport[mid][column] <= x) a = mid;
    else b = mid;
  }
  const lo = transport[a], hi = transport[b], out = 1 - column;
  const u = (x - lo[column]) / (hi[column] - lo[column]);
  return lo[out] + (hi[out] - lo[out]) * u;
}

export function filmSeconds(seconds) { return between(seconds, 1); }
export function storyPace(id){
  const row=intervals.get(id);
  return row?(row[2]-row[1])/(row[4]-row[3]):1;
}
export function storySeconds(time,id,voice,tail=0){
  const row=id?intervals.get(id):null;
  if(row&&Number.isFinite(voice)&&voice>=0&&time>=row[1]&&time<=row[2]){
    return Math.min(row[4],row[3]+voice);
  }
  return time >= 270 ? STORY_END + clamp(tail, 0, STORY_TAIL) : between(time, 0);
}


// In Story the old clock still identifies saved positions. Use the same
// conversion as the visible timeline to start each fade in real seconds.
const actsWithMusic = [70, 194];
const chapterCues = actsWithMusic.map(storyTime => storySeconds(storyTime));
export function musicChapter(time, actIndex, edition = 'story', rate = 1, lead = 4.5) {
  if (time >= 194 || actIndex >= 5) return Math.max(5, actIndex);
  const target = time >= 70 ? 1 : 0;
  if (edition === 'story') {
    // All supported speeds are at most 2x. The normal clock runs at most
    // slightly faster than film time in the short gaps between clips.
    if (time + lead * rate + 2 < actsWithMusic[target]) return actIndex;
    if (storySeconds(time) + lead * rate + 1e-8 < chapterCues[target]) return actIndex;
  } else if (time + lead < actsWithMusic[target]) return actIndex;
  return target ? 5 : 2;
}
