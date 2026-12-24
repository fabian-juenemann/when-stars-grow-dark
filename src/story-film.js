// The Story film: which place is in view at every moment, where the camera stands and how the light changes.
// Everything is a function of the film time, so jumping to a moment shows the same picture as playing to it.
// Times come from the sentences of the narration. A new recording moves the pictures with it.
import { ScaleTrack } from '/saltkit/engine/scale-track.js';
import { clamp, lerp, smooth } from '/saltkit/engine/math.js';

const glide = (a, b, t) => { const u = clamp((t - a) / (b - a), 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };

export function createStoryFilm(narration) {
  const cue = new Map(narration.cuesStory.map(c => [c.id, c]));
  const id = (scene, line) => `f${String(scene).padStart(2, '0')}_${line}`;
  // Start and end of a sentence, and the start of a scene.
  const at = (scene, line) => cue.get(id(scene, line)).start, to = (scene, line) => cue.get(id(scene, line)).end;
  const S = [0, ...narration.scenes, narration.duration], END = narration.duration;
  // The star of the beginning: the share of its light that was missing, and the days that its two pairs need for one round.
  const { dip: missing, rounds: [round, faster] } = narration.storyStars[0];

  // The way out to the horizon and the fall back, as places on the journey between the Universe (0) and the Sun (28).
  const net = to(2, 4) + .2, fall = S[3] - 1.6, home = at(3, 1) - .35;
  const journey = new ScaleTrack([
    [S[2], 25.7], [S[2] + 2.2, 23.2], [at(2, 1) + 3.6, 16.2], [at(2, 1) + 5.2, 14.2], [to(2, 1) + .6, 9.4], [to(2, 1) + 2.2, 3.4],
    [at(2, 2) + 1.2, 1.36], [to(2, 4), 1.27], [fall, 1.42], [fall + 1.1, 2.4], [fall + 2.3, 8.9], [fall + 3.3, 14.8], [home, 27.7]
  ]);
  const one = new Float64Array(1);

  // The survey of the Milky Way, as places on the orbit around it (70 to 194).
  const survey = new ScaleTrack([
    [S[5], 70.1], [at(5, 3), 71.2], [at(6, 1), 72.4], [at(6, 1) + 5.5, 78], [at(6, 2) + 4, 98], [to(6, 3), 118], [S[8], 136]
  ]);

  const dark = (t, ...cuts) => { let v = 0; for (const [c, before, after] of cuts) v = Math.max(v, t < c ? smooth(c - before, c, t) : 1 - smooth(c, c + after, t)); return v; };

  // One star of the four. zoom 1 is the picture of the free flight. The dip is the share of the light that is missing.
  const first = t => { // a star grows dark, and the picture with it
    const dip = smooth(at(1, 2) + 1.2, to(1, 2) + .3, t) * (1 - smooth(at(1, 3) - 1.7, at(1, 3) + .5, t));
    const leave = smooth(S[2] - 2.1, S[2], t);
    return { place: 'star', star: 0, model: null, phase: .02, flux: 1 - missing * dip, light: 1 - .56 * dip, yaw: .10 * t / S[2], pitch: 0,
      zoom: lerp(1.75, 1.45, glide(0, S[2] - 2, t)) * Math.exp(3.4 * leave * leave), veil: Math.max(1 - smooth(.2, 3, t), smooth(S[2] - .5, S[2], t)) };
  };
  const pairs = t => { // two suns, then two more
    const near = at(8, 2) - .1, more = at(8, 5), four = at(8, 7);
    if (t < near) return { place: 'star', star: 0, model: null, phase: .02, flux: 1, light: 1, yaw: 0, pitch: 0, zoom: 1.45 + 30 * Math.exp(-(t - S[8]) * 2.4), veil: Math.max(1 - smooth(S[8], S[8] + .7, t), smooth(near - .5, near, t)) };
    // The eclipse falls on "one hides the other". Both pairs turn as fast against each other as measured.
    const hide = at(8, 3) + 3.1, turns = (t - hide) / 23;
    const open = glide(more - .9, more + 2.6, t), wide = glide(four - .4, four + 3.8, t), swing = glide(more - .6, S[9] + 2, t);
    return { place: 'star', star: 0, model: 'quadruple-system', phase: .5 + .27 * swing, pairs: { first: turns, second: turns * round / faster, shown: smooth(more - .7, more + 1.1, t) }, light: 1, yaw: lerp(-.06, .10, glide(near, S[9], t)), pitch: lerp(.02, .16, open),
      zoom: lerp(lerp(.62, 1.0, open), 1.32, wide), veil: Math.max(1 - smooth(near, near + .8, t), smooth(S[9] - .7, S[9], t)) };
  };
  const tilt = t => { const u = clamp((t - S[9]) / (S[10] - S[9]), 0, 1); return { place: 'star', star: 1, model: 'tilting-orbit', phase: lerp(.04, .96, u), light: 1, yaw: lerp(-.30, .18, u), pitch: lerp(.34, .12, u),
    unseen: smooth(at(9, 4) - .2, at(9, 4) + 1.6, t), zoom: lerp(lerp(.98, .80, glide(S[9], at(9, 4) - .8, t)), 1.24, glide(at(9, 4) - .8, at(9, 4) + 3, t)), veil: dark(t, [S[9], 1, .9], [S[10], .7, 1]) }; };
  const ring = t => { const u = clamp((t - S[10]) / (S[11] - S[10]), 0, 1); return { place: 'star', star: 2, model: 'be-star-envelope', phase: lerp(.06, .72, glide(0, 1, u)), light: 1, yaw: lerp(-.25, .22, u), pitch: lerp(.24, -.02, glide(.15, .9, u)), zoom: lerp(.95, 1.45, glide(.1, 1, u)), veil: dark(t, [S[10], 1, .9], [S[11], .7, 1]) }; };
  const dust = t => { const date = to(11, 3) + .2, u = clamp((t - S[11]) / (S[12] - S[11]), 0, 1), sink = glide(at(11, 1) + .8, date, t), out = glide(date + .3, S[12] + 1.5, t);
    return { place: 'star', star: 3, model: 'dust-ring', phase: lerp(lerp(.14, .5, sink), .80, out), light: 1, yaw: lerp(.20, -.16, u), pitch: lerp(lerp(.34, .115, sink), .26, out), zoom: lerp(1.30, .92, sink) * (1 + .4 * out), veil: dark(t, [S[11], 1, .9]) }; };

  const stars = (t, scene) => scene === 1 ? first(t) : scene === 8 ? pairs(t) : scene === 9 ? tilt(t) : scene === 10 ? ring(t) : dust(t);
  // The camera draws away from the last star before the Milky Way comes back.
  const away = S[12] + 1.9;

  function sceneAt(t) { let k = 1; while (k < 12 && t >= S[k + 1]) k++; return k; }

  function frame(t) {
    const scene = sceneAt(t);
    if (scene === 1 || (scene >= 8 && scene <= 11)) return stars(t, scene);
    if (scene === 12 && t < away) { const f = dust(t); f.zoom *= Math.exp(2.4 * glide(S[12], away, t)); f.veil = smooth(away - .8, away, t); return f; }
    if (scene === 2 || (scene === 3 && t < home)) {
      const pull = smooth(net, net + 4.1, t) * (1 - smooth(fall, fall + 1.2, t));
      return { place: 'universe', at: journey.sample(t, one)[0], pull, wave: smooth(net + .1, net + 3.2, t),
        net: 1.65 * smooth(net + .13, net + 1.7, t) * (1 - smooth(fall + .1, fall + 1.4, t)), veil: Math.max(1 - smooth(S[2], S[2] + .9, t), smooth(home - .35, home, t)) };
    }
    if (scene === 3 || scene === 4) {
      const pass = at(3, 2) + 2.2, there = at(3, 4) + .8, off = at(3, 5), dusk = to(3, 5) + .6;
      return { place: 'earth', arrive: glide(home - .6, home + 2.6, t), rest: clamp((t - home) / (pass - home), 0, 1), pass: glide(pass, there, t), around: clamp((t - there) / (S[4] - there), 0, 1),
        scan: smooth(there - 1.2, there + .8, t) * (1 - smooth(off + .5, off + 2.1, t)), spin: 1 - smooth(off + .5, off + 3.2, t), look: glide(S[4] - 1.2, S[4] + 1.6, t),
        visits: visitsAt(t), again: smooth(dusk, S[4] + .8, t), veil: Math.max(1 - smooth(home, home + .5, t), smooth(S[5] - .55, S[5], t)) };
    }
    if (scene === 12) return { place: 'ending', u: glide(away - 3, END, t), rings: smooth(at(12, 8) - .2, at(12, 8) + 1, t), veil: 1 - smooth(away, away + .8, t) };
    const s = survey.sample(t, one)[0], swarm = smooth(at(6, 2) + 4.6, to(6, 3) - .2, t);
    // The waves run while the search goes through the stars, and once more when a prediction comes true.
    let wave = [-10, 0];
    if (t > at(6, 1) - .4 && t < to(6, 2) + .4) { const q = (t - at(6, 1) + .4) / (to(6, 2) - at(6, 1) + .8), c = q * 3 % 1; wave = [c * 1.65, .9 * Math.sin(Math.PI * c) * smooth(0, .06, q) * (1 - smooth(.94, 1, q))]; }
    const right = at(7, 4) + 5.2;
    if (t > right && t < right + 6) { const c = (t - right) / 2 % 1; wave = [c * 1.65, .85 * Math.sin(Math.PI * c)]; }
    const dive = scene === 7 ? lerp(.44 * glide(S[7] - .5, at(7, 4) + 4, t), 1, glide(to(7, 5) - .6, S[8], t)) : 0;
    // The far side of the orbit would leave the Milky Way small. The search stays closer to it.
    const near = 1 - .36 * smooth(74, 84, s) * (1 - smooth(108, 126, s));
    return { place: 'survey', at: s, near, dive, gaia: smooth(S[5] + .4, S[5] + 2.2, t) * (1 - swarm), reveal: swarm, wave,
      examined: smooth(at(7, 4) + .2, at(7, 4) + 2.2, t),
      veil: Math.max(dark(t, [S[5], .55, 1.1]), smooth(S[8] - .7, S[8], t)) };
  }

  // Share of the visits that Gaia has made: all up to the dark day first, then the two of that day, then the rest.
  function visitsAt(t) {
    const day = at(4, 3) + .9;
    return { near: glide(day - .6, day + 4.6, t), before: glide(at(4, 1), to(4, 2) + .2, t), shallow: smooth(day, day + .35, t), deep: smooth(day + 2.9, day + 3.9, t), back: smooth(day + 4.4, day + 5.1, t), after: smooth(to(4, 3) + .5, S[5] - .2, t) };
  }

  // One moment of every place, closer together where the view opens fast.
  const rehearsal = [.3, 1.5, 3, 5, 7, 8, 8.5, 9, 9.5, 10, 10.5, 11, 12, 14].map(s => S[2] + s)
    .concat(net + 1, net + 4, fall + .5, fall + 1.5, fall + 2.5, fall + 3.3, home + .4, at(3, 3), at(3, 4) + 3, at(4, 2), at(4, 3) + 3, S[5] + .4, at(5, 3), at(6, 1) + 2, at(6, 2), to(6, 3), at(7, 3), at(7, 4) + 6, to(7, 5), at(8, 1), at(8, 3), at(8, 6), at(9, 2), at(10, 2), at(11, 1), away + .5, at(12, 4), at(12, 8) + 1);
  return { rehearsal, models: ['quadruple-system', 'tilting-orbit', 'be-star-envelope', 'dust-ring'], frame, sceneAt, scenes: S.slice(1, 13), home, away, end: END };
}
