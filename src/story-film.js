// The Story film: which place is in view at every moment, where the camera stands and how the light changes.
// Everything is a function of the film time, so jumping to a moment shows the same picture as playing to it.
// Times come from the sentences of the narration. A new recording moves the pictures with it.
import { ScaleTrack } from '/saltkit/engine/scale-track.js';
import { clamp, lerp, smooth } from '/saltkit/engine/math.js';
import { gentleParts } from './calm.js';
import { STORY_TAIL } from './story-score.js';

/** The Sun on the way home, in radii of the drawn Earth. It is drawn far too close and too small: the real distance is about 23,500 radii, the real size 109. */
export const SUN_ON_THE_WAY = { distance: 90, radius: 9 };
/** The angle between the two telescopes of Gaia as a share of a turn, and how long the film shows a turn that took six hours. */
const SECOND_EYE = 106.5 / 360, TURN = 4.8;

const glide = (a, b, t) => { const u = clamp((t - a) / (b - a), 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };

// A long way at one steady pace: it speeds up in the first part and slows down in the last, and in between nothing changes.
const cruise = (a, b, t, ramp = .3) => {
  const u = clamp((t - a) / (b - a), 0, 1), part = x => ramp * (x * x * x - x * x * x * x / 2);
  return (u < ramp ? part(u / ramp) : u > 1 - ramp ? 1 - ramp - part((1 - u) / ramp) : u - ramp / 2) / (1 - ramp);
};

export function createStoryFilm(narration) {
  const cue = new Map(narration.cuesStory.map(c => [c.id, c]));
  const id = (scene, line) => `f${String(scene).padStart(2, '0')}_${line}`;
  // Start and end of a sentence, and the start of a scene.
  const at = (scene, line) => cue.get(id(scene, line)).start, to = (scene, line) => cue.get(id(scene, line)).end;
  const S = [0, ...narration.scenes, narration.duration], END = narration.duration;
  // The star of the beginning: the share of its light that was missing, and the days that its two pairs need for one round.
  const { dip: missing, rounds: [round, faster] } = narration.storyStars[0], { rise } = narration.storyStars[2];

  // The way out to the horizon and the fall back, as places on the journey between the Universe (0) and the Sun (28). Both take about nine
  // seconds beyond the Milky Way, without a stop: slow where the many galaxies, their clusters and the web come into the picture.
  const net = to(2, 4) + .2, fall = to(2, 6) + .2, home = at(3, 1) - 6.4, many = at(2, '1b'), edge = at(2, 2);
  const journey = new ScaleTrack([
    [S[2], 25.7], [S[2] + 2.2, 23.2], [at(2, 1) + 3.6, 16.2], [at(2, 1) + 5.2, 14.2], [many - 1.2, 11.2], [many + .4, 8.8], [many + 3, 6.2], [many + 5, 4.4], [many + 7, 2.9],
    [edge, 1.9], [edge + 1.2, 1.36], [to(2, 4), 1.27], [fall, 1.42], [fall + 1.2, 1.95], [fall + 2.8, 3.1], [fall + 4.4, 4.9], [fall + 5.8, 7.2], [fall + 6.9, 10.4], [home - 4.6, 13.6], [home - 3.3, 17.4], [home - 2.2, 20.6], [home - 1.1, 23.6], [home - .35, 26.2], [home, 28]
  ]);
  const one = new Float64Array(1);

  // The survey of the Milky Way, as places on the orbit around it (70 to 194).
  const survey = new ScaleTrack([
    [S[5], 70.1], [at(5, 3), 71.2], [at(6, 1), 72.4], [at(6, 1) + 5.5, 78], [at(6, 2) + 4, 98], [to(6, 3), 118], [S[8], 136]
  ]);

  // Home leads past the Sun. The path starts behind it, in line with the Earth, passes its edge and ends beside the Earth. Places are
  // distances towards the Sun, to the side and up. The pace follows the distance to what is near and slows down all the way.
  const there = at(3, 1) + 1.8, past = SUN_ON_THE_WAY.distance;
  const way = (() => {
    const place = q => { // q: 0 far behind the Sun, where it is a point, 1 beside it, 2 beside the Earth
      const a = Math.min(1, q), b = Math.max(0, q - 1), out = smooth(0, 1, a), back = smooth(0, 1, b);
      return [lerp(lerp(past + 1060, past, 1 - (1 - a) ** 4), 7.5, 1 - (1 - b) ** 2.2), lerp(-15.5 * out, -5.45, back), lerp(2.6 * out, .94, back)];
    };
    const spots = Array.from({ length: 401 }, (_, i) => place(i / 200)), sum = [0];
    for (let i = 1; i < spots.length; i++) {
      const [x, y, z] = spots[i], [a, b, c] = spots[i - 1];
      sum.push(sum[i - 1] + Math.hypot(x - a, y - b, z - c) * (1 / Math.hypot(x - past, y, z) + 1 / Math.hypot(x, y, z)));
    }
    // Steady past the Sun, so that it is in view as long as its sentence lasts, then slower and slower.
    const LAST = .35, when = s => s < (1 - LAST) / (1 - LAST / 2) ? s * (1 - LAST / 2) : 1 - Math.sqrt((1 - s) * 2 * LAST * (1 - LAST / 2));
    return new ScaleTrack(spots.map((spot, i) => [home + (there - home) * when(sum[i] / sum.at(-1)), ...spot]).filter((row, i, all) => !i || row[0] > all[i - 1][0]));
  })();
  const spot = new Float64Array(3);

  // Gaia turns once in six hours, and both of its telescopes pass the star, one 106.5 degrees behind the other. The three looks of the dark
  // day are such a pair and the look before it, just as they were measured. The last visits before that day come without their pauses of weeks.
  const deepest = at(4, 3) + 4.6;
  const looks = [-3, SECOND_EYE - 3, -2, SECOND_EYE - 2, -1, SECOND_EYE - 1, 0, SECOND_EYE].map(n => deepest + n * TURN);
  const stop = at(3, 5) + .5, restart = [S[4] + .5, looks[0] - .5];
  // The angle that Gaia has turned, 0 at the deepest look. Slow at first, then switched off, then in time-lapse.
  const run = (a, b, t) => { const u = clamp((t - a) / (b - a), 0, 1); return (b - a) * (u * u * u - u * u * u * u / 2) + Math.max(0, t - b); };
  function turned(t) {
    const fast = 2 * Math.PI / TURN, still = -fast * (deepest - (restart[0] + restart[1]) / 2);
    return t > restart[0] ? still + fast * run(...restart, t) : still - .24 * (stop + 1.35 - (t - run(stop, stop + 2.7, t)));
  }

  // From one of the four stars to the next the way leads through the field of stars, from its place to the place of the other. The words that
  // lead over to the next star are heard on the way.
  const flights = [[to(8, 7), at(9, 2)], [to(9, 5), at(10, 1)], [to(10, 4), at(11, 1)]].map(([told, next], i) => ({ from: i, to: i + 1, start: told + 1.4, end: next - 1.6 }));

  const dark = (t, ...cuts) => { let v = 0; for (const [c, before, after] of cuts) v = Math.max(v, t < c ? smooth(c - before, c, t) : 1 - smooth(c, c + after, t)); return v; };

  // One star of the four. zoom 1 is the picture of the free flight. The dip is the share of the light that is missing.
  const first = t => { // a star grows dark, and the picture with it
    const dip = smooth(at(1, 2) + 1.2, to(1, 2) + .3, t) * (1 - smooth(at(1, 3) - 1.7, at(1, 3) + .5, t));
    const leave = smooth(S[2] - 2.1, S[2], t);
    return { place: 'star', star: 0, model: null, phase: .02, flux: 1 - missing * dip, light: 1 - .56 * dip, yaw: .10 * t / S[2], pitch: 0,
      zoom: lerp(1.75, 1.45, glide(0, S[2] - 2, t)) * Math.exp(2.3 * leave * leave), veil: 1 - smooth(.2, 3, t) };
  };
  const pairs = t => { // two suns, then two more
    // One point of light from afar. It comes closer, and it is two stars.
    const near = S[8], more = at(8, 5), four = at(8, 7);
    // The eclipse falls on "one hides the other". Both pairs turn as fast against each other as measured.
    const hide = at(8, 3) + 3.1, turns = (t - hide) / 23;
    const open = glide(more - .9, more + 2.6, t), wide = glide(four - .4, four + 3.8, t), swing = glide(more - .6, S[9] + 2, t);
    return { place: 'star', star: 0, model: 'quadruple-system', phase: .5 + .27 * swing, pairs: { first: turns, second: turns * round / faster, shown: smooth(more - .7, more + 1.1, t) }, light: 1, yaw: lerp(-.06, .10, glide(near, S[9], t)), pitch: lerp(.02, .16, open),
      zoom: lerp(lerp(.62, 1.0, open), 1.32, wide) * Math.exp(2.8 * Math.exp(-1.9 * (t - near))), veil: 0 };
  };
  const tilt = t => { const u = clamp((t - flights[0].end) / (flights[1].start - flights[0].end), 0, 1); return { place: 'star', star: 1, model: 'tilting-orbit', phase: lerp(.04, .96, u), light: 1, yaw: lerp(-.30, .18, u), pitch: lerp(.34, .12, u),
    unseen: smooth(at(9, 4) - .2, at(9, 4) + 1.6, t), zoom: lerp(lerp(.98, .80, glide(flights[0].end, at(9, 4) - .8, t)), 1.24, glide(at(9, 4) - .8, at(9, 4) + 3, t)), veil: 0 }; };
  // The star that grew brighter, three times. At the last sentence the gas appears that probably did it, and the light swells with it once more.
  const surge = (t, up, top, gone) => smooth(up, top, t) * (1 - smooth(top + .15, gone, t));
  const flare = t => {
    const from = flights[1].end, u = clamp((t - from) / (flights[2].start - from), 0, 1), year = to(10, 1) - at(10, 1), again = to(10, 3) - at(10, 3), told = to(10, 4) - at(10, 4);
    const light = Math.max(surge(t, at(10, 1) + .22 * year, at(10, 1) + .56 * year, to(10, 1) + .7), .6 * surge(t, at(10, 3) + .34 * again, at(10, 3) + .56 * again, at(10, 3) + .76 * again), .6 * surge(t, at(10, 3) + .78 * again, to(10, 3) + .1, to(10, 3) + 1.3));
    const out = glide(at(10, 4) + .1 * told, to(10, 4) + .9, t), burst = surge(t, at(10, 4) + .12 * told, at(10, 4) + .4 * told, to(10, 4) + 1.4), up = Math.max(light, .6 * burst);
    return { place: 'star', star: 2, model: 'be-star-envelope', phase: lerp(.2, .66, out), glow: { gas: smooth(at(10, 4), at(10, 4) + .45 * told, t), burst }, flux: 1 + rise * up, light: .72 * (1 + rise * up),
      yaw: lerp(-.25, .22, u), pitch: lerp(.05, .30, glide(at(10, 4) - 1.5, to(10, 4), t)), zoom: lerp(lerp(1.0, .92, u), 1.5, glide(at(10, 4) - .8, to(10, 4) + .6, t)), veil: 0 };
  };
  // A clear white star. Fine dust comes up in front of it, once. Only at "perhaps" the picture goes back, through a short darkness, to what may have made it.
  const crash = t => {
    const from = flights[2].end, back = at(11, 4) - .35, u = clamp((t - from) / (S[12] - from), 0, 1), half = lerp(at(11, 4), to(11, 4), .5);
    const phase = t < back ? lerp(.42, .70, glide(at(11, 1), back, t)) : lerp(lerp(.13, .262, clamp((t - back) / (half - back), 0, 1)), .40, clamp((t - half) / (S[12] + 1.9 - half), 0, 1));
    const shown = t < back ? lerp(.45 * smooth(at(11, 1) + .2, at(11, 1) + 2.4, t), 1, smooth(at(11, 2) + .8, at(11, 3) + 1, t)) : 1;
    return { place: 'star', star: 3, model: 'worlds-collide', phase, dust: { shown, rocks: t < back ? 0 : 1 }, light: 1, yaw: lerp(.20, -.16, u), pitch: lerp(.10, .24, glide(from, back, t)), zoom: lerp(1.05, 1.32, glide(at(11, 2), at(11, 4), t)), veil: dark(t, [back, .45, .55]) };
  };

  function stars(t) {
    const flight = flights.find(f => t >= f.start && t < f.end);
    if (flight) {
      const { from, to: next, start, end } = flight;
      return { place: 'flight', from, to: next, u: (t - start) / (end - start), veil: 0 };
    }
    const past = flights.findLast(f => t >= f.end), coming = flights.find(f => t < f.start), f = [pairs, tilt, flare, crash][past ? past.to : 0](t);
    // The picture draws back from the star before the flight, and the next star grows out of a point.
    if (coming) { const q = clamp((t - coming.start) / 1.25 + 1, 0, 1); f.zoom *= Math.exp(2.3 * q * q); }
    if (past) { f.zoom *= Math.exp(2.3 * Math.exp(-2.2 * (t - past.end))); }
    return f;
  }
  // The camera draws away from the last star before the Milky Way comes back.
  const away = S[12] + 1.9;

  // One place goes over into the next in the night: everything falls dark but the star, or the Sun, that both of them share. So the way from
  // one place to the next is one movement without a cut.
  const nights = [[S[2], .5, 1], [home, 1.1, .9], [S[5], 1, 1.2], [S[8], 1.1, .6], [away, .5, 1.1], ...flights.flatMap(f => [[f.start, .5, .8], [f.end, 1.1, .6]])];
  const night = t => .94 * dark(t, ...nights);

  function sceneAt(t) { let k = 1; while (k < 12 && t >= S[k + 1]) k++; return k; }

  function frame(t) { return { ...picture(t), dim: night(t) }; }

  function picture(t) {
    const scene = sceneAt(t);
    if (scene === 1) return first(t);
    if (scene >= 8 && scene <= 11) return stars(t);
    if (scene === 12 && t < away) { const f = stars(t); f.zoom *= Math.exp(2.3 * glide(S[12], away, t)); return { ...f, last: true }; }
    if (scene === 2 || (scene === 3 && t < home)) {
      const pull = smooth(net, net + 4.1, t) * (1 - smooth(fall, fall + 1.2, t));
      return { place: 'universe', at: journey.sample(t, one)[0], pull, wave: smooth(net + .1, net + 3.2, t),
        net: 1.65 * smooth(net + .13, net + 1.7, t) * (1 - smooth(fall + .1, fall + 1.4, t)),
        // Out of the star of the beginning, which stays bright while the sentence calls it one of a hundred billion. On the way back the home
        // galaxy lights up when it is called home, and the Sun when it is called one star in it.
        leave: 1 - glide(S[2] - .3, S[2] + 3.2, t), one: 1 - smooth(at(2, 1) + 2.2, at(2, 1) + 3.6, t),
        home: smooth(at(2, 7) + 1.6, at(2, 7) + 2.3, t) * (1 - smooth(fall + 6.5, fall + 7.5, t)), flash: smooth(at(2, 7) + 1.6, at(2, 7) + 3.2, t), sun: smooth(home - 3.7, home - 3, t), near: glide(home - 3.4, home, t), veil: 0 };
    }
    if (scene === 3 || scene === 4) {
      const pass = at(3, 2) + 2.2, beside = at(3, 4) + .4;
      way.sample(t, spot);
      return { place: 'earth', way: [...spot], sun: t < pass, rest: smooth(there - .8, pass, t), pass: glide(pass, beside, t), around: clamp((t - beside) / (S[4] - beside), 0, 1),
        scan: Math.max(smooth(beside - 1.6, beside + .4, t) * (1 - smooth(stop, stop + 1.6, t)), smooth(S[4] + .3, S[4] + 1.6, t)), turn: turned(t), look: glide(S[4] - .3, S[4] + 3.2, t), drift: clamp((t - S[4]) / (S[5] - S[4]), 0, 1),
        visits: visitsAt(t), veil: 0 };
    }
    // One long curve from the last star around the Milky Way, which never leaves the picture. It is slow enough to look smooth with 30
    // pictures a second on any device. The camera draws back in the last sentence, and the person takes over from there.
    if (scene === 12) return { place: 'ending', u: glide(away - 3, END, t), rings: smooth(END - 3.2, END - 2.2, t), arc: cruise(away, away + 28, t), look: smooth(away, away + 5, t), one: 1 - smooth(away - .1, away + .9, t), pull: clamp((t - END) / STORY_TAIL + 1, 0, 1), veil: 0 };
    const s = survey.sample(t, one)[0], swarm = smooth(at(6, 2) + 4.6, to(6, 3) - .2, t);
    // The waves run while the search goes through the stars, and once more when a prediction comes true.
    let wave = [-10, 0];
    if (t > at(6, 1) - .4 && t < to(6, 2) + .4) { const q = (t - at(6, 1) + .4) / (to(6, 2) - at(6, 1) + .8), c = q * 3 % 1; wave = [c * 1.65, .9 * Math.sin(Math.PI * c) * smooth(0, .06, q) * (1 - smooth(.94, 1, q))]; }
    const right = at(7, 4) + 5.2;
    if (t > right && t < right + 6) { const c = (t - right) / 2 % 1; wave = [c * 1.65, .85 * Math.sin(Math.PI * c)]; }
    const dive = scene === 7 ? lerp(.44 * glide(S[7] - .5, at(7, 4) + 4, t), 1, glide(to(7, 5) + .5, S[8], t)) : 0;
    // The far side of the orbit would leave the Milky Way small. The search stays closer to it.
    const near = 1 - .36 * smooth(74, 84, s) * (1 - smooth(108, 126, s));
    return { place: 'survey', at: s, near, dive, gaia: smooth(S[5] + .4, S[5] + 2.2, t) * (1 - swarm), reveal: swarm, wave,
      examined: smooth(at(7, 4) + .2, at(7, 4) + 2.2, t),
      // From the star that Gaia looked at to all the others, and at the end back to it: it lights up, and the flight goes there.
      turn: 1 - glide(S[5] + .5, S[5] + 4.6, t), one: Math.max(1 - smooth(S[5] + 2, S[5] + 3.6, t), smooth(to(7, 5) + .1, to(7, 5) + .8, t)), close: glide(to(7, 5) + .5, S[8], t), veil: 0 };
  }

  // Every look leaves one dot. made: how far each dot has come, day: how much of the three steps of the dark day the star has gone through,
  // ray: the light that runs from the star to Gaia while a telescope points at it.
  function visitsAt(t) {
    const [, , , , before, first, second, third] = looks, late = t > first;
    const made = looks.map(m => glide(m - .05, m + .75, t)), ray = Math.max(...looks.map(m => smooth(m - .16, m, t) * (1 - smooth(m + .1, m + .6, t))));
    // The words that say what a dot is, once, and what its height means.
    const words = late ? smooth(second + .7, second + 1.2, t) * (1 - smooth(S[5] - 1.1, S[5] - .6, t)) : smooth(looks[1] + .2, looks[1] + .7, t) * (1 - smooth(before - .9, before - .3, t));
    return { made, ray, day: [smooth(before + .5, first, t), smooth(first + .3, second, t), smooth(second + .3, third, t)], words, late, shown: smooth(S[4] + .6, S[4] + 2, t) };
  }

  // One moment of every place, closer together where the view opens fast.
  const rehearsal = [.3, 1.5, 3, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19.5].map(s => S[2] + s)
    .concat(...nights.flatMap(([c]) => [c - .1, c + .1]), net + 1, net + 4, fall + .5, fall + 2, fall + 3.5, fall + 5, fall + 6.2, fall + 7.2, fall + 8.4, home + .2, home + 1.6, home + 2.6, home + 4, at(3, 3), at(3, 4) + 3, at(4, 2), at(4, 3) + 5.5, S[5] + .4, at(5, 3), at(6, 1) + 2, at(6, 2), to(6, 3), at(7, 3), at(7, 4) + 6, to(7, 5), at(8, 1), at(8, 3), at(8, 6), at(9, 2), at(10, 2), at(11, 1), ...flights.flatMap(f => [f.start + .1, (f.start + f.end) / 2, f.end - .2]), away + .5, at(12, 4), END - 1, END - .1);
  // How fast a star moves in the picture: the change of size and direction in a second, 1 is the limit up to which 30
  // pictures a second look the same. The flights between the places always get all of them.
  function speed(t) {
    const h = .1, a = frame(t), b = frame(t + h);
    if (a.place !== 'star' || b.place !== 'star' || a.star !== b.star || a.model !== b.model) return Infinity;
    return Math.max(Math.abs(Math.log(b.zoom / a.zoom)), Math.abs(b.yaw - a.yaw), Math.abs(b.pitch - a.pitch), Math.abs(b.phase - a.phase)) / h / .1;
  }
  const gentle = gentleParts(speed, END);
  // The parts in which the whole picture moves fast: out to the horizon and home to the Earth, into the first star, from star to star, and the
  // last step back. They get all pictures wherever the device draws them evenly, also where the page saves energy.
  const swift = [[S[2] - .5, at(3, 4) + 1], [S[8] - 1.2, S[8] + 1.5], ...flights.map(f => [f.start - 1.3, f.end + 1.2]), [END - STORY_TAIL - .2, END + 1]];
  return { rehearsal, gentle, swift, models: ['quadruple-system', 'tilting-orbit', 'be-star-envelope', 'worlds-collide'], frame, sceneAt, scenes: S.slice(1, 13), home, away, looks, flights, end: END };
}
