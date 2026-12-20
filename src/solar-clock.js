// Normal performance seconds and the film coordinates used in saved links.
// One millisecond of film time cannot be treated as one millisecond of
// narration. In particular, keep the short outward slot at full precision.
export const SOLAR_LINE = 's02_01';
export const HOMEWARD_SECONDS = 31;
// The cue starts 1.5 seconds after the solar cut. Its slot extends beyond
// the last spoken word and ends 1.8 seconds before the Europe shot.
export const SOLAR_SECONDS = HOMEWARD_SECONDS - 1.5 - 1.8;
export const SOLAR_RATE = 12.7 / SOLAR_SECONDS;
export const OUTWARD_LINE = 's02_05';
export const OUTWARD_START = 69.6;
export const OUTWARD_END = 70;
export const OUTWARD_SECONDS = 30;
export const OUTWARD_RATE = (OUTWARD_END - OUTWARD_START) / OUTWARD_SECONDS;
export const SOLAR_PEAKS = [6.5, 13.6, 20.5, 27];
export const OUTWARD_PEAKS = [2.5125, 4.9125, 8.7, 13.9125, 18.9, 23.7375, 28.5];

export function solarElapsed(time) {
  return time <= 29.5 ? time - 29.5 : time >= 42.2 ?
    SOLAR_SECONDS + (time - 42.2) : (time - 29.5) / SOLAR_RATE;
}

export function solarProgress(seconds, derivative = false) {
  return derivative ? 1 / HOMEWARD_SECONDS : Math.min(1, Math.max(0, (seconds + 1.5) / HOMEWARD_SECONDS));
}

export function isOutward(time) {
  return time >= OUTWARD_START && time < OUTWARD_END;
}

export function outwardProgress(time) {
  return Math.min(1, Math.max(0, (time - OUTWARD_START) / (OUTWARD_END - OUTWARD_START)));
}

// Spend only the remaining fraction of this frame on a new shot. A normal
// step here would otherwise skip several seconds on a busy mobile device.
export function outwardFrame(time, target, step, voice = null, wait = false) {
  if (time >= OUTWARD_END || target < OUTWARD_START || !(step > 0)) return target;
  if (time < OUTWARD_START) {
    const left = step * (target - OUTWARD_START) / (target - time);
    return OUTWARD_START + left * OUTWARD_RATE;
  }
  if (wait) return time;
  if (Number.isFinite(voice)) {
    const difference = voice - ((time - OUTWARD_START) / OUTWARD_RATE + step);
    if (Math.abs(difference) < .75) {
      step += Math.max(-step * .12, Math.min(step * .12, difference * (1 - Math.exp(-6 * step))));
    }
  }
  const remaining = (OUTWARD_END - time) / OUTWARD_RATE;
  return step + 1e-10 >= remaining ?
    OUTWARD_END + Math.max(0, step - remaining) : time + step * OUTWARD_RATE;
}

export function journeySubject(journey, t) {
  if (journey === 'outward') {
    return t < 3.4875 ? 'Mars' : t < 6.45 ? 'Asteroid belt' : t < 10.725 ? 'Jupiter' :
      t < 16.35 ? 'Saturn' : t < 20.85 ? 'Uranus' : t < 26.325 ? 'Neptune' : 'The Sun';
  }
  return t < 9.1 ? 'The Sun' : t < 17 ? 'Mercury' : t < 23.6 ? 'Venus' : 'Earth and Moon';
}

// Hold one small caption near each encounter. The objects and distances
// use separate scales. These are models, not documentary photographs.
const innerCaptions = [
  { scale: 'THE SUN', note: 'Modelled surface' },
  { scale: 'MERCURY', note: 'A cratered world' },
  { scale: 'VENUS', note: 'Sunlight on the cloud tops' },
  { scale: 'EARTH AND MOON', note: 'A view towards Europe' }
];
const outerCaptions = [
  { scale: 'MARS', note: 'Leaving the inner planets' },
  { scale: 'ASTEROID BELT', note: 'Illustrative view · rocky bodies enlarged' },
  { scale: 'JUPITER', note: 'Look for the Great Red Spot' },
  { scale: 'SATURN', note: 'Sunlight through icy rings' },
  { scale: 'URANUS', note: 'A world tilted on its side' },
  { scale: 'NEPTUNE', note: 'The outermost planet' },
  { scale: 'THE SUN', note: 'Looking back towards home' }
];
export function journeyLabel(journey, u) {
  const away = journey === 'outward';
  const peaks = away ? OUTWARD_PEAKS : SOLAR_PEAKS;
  const seconds = (away ? OUTWARD_SECONDS : HOMEWARD_SECONDS) * u;
  for (let i = 0; i < peaks.length; i++) {
    const halfWidth = away ? (i < 2 ? 1.12 : i === 6 ? 1.68 : 1.9) : (i === 3 ? 1.8 : 2.45);
    if (Math.abs(seconds - peaks[i]) < halfWidth)
      return (away ? outerCaptions : innerCaptions)[i];
  }
  return null;
}

export function solarCaption(seconds) {
  if (seconds >= 0 && seconds < 3.64) return 'To catch those shadows, we turn towards home.';
  if (seconds >= 10.26 && seconds < 13.58) return 'We pass Mercury, the closest planet to the Sun.';
  if (seconds >= 17.14 && seconds < 21.1) return 'Then Venus. Its thick clouds hide the surface.';
  if (seconds >= 23.41 && seconds < 27.38) return 'Earth. The little blue world we all call home.';
  return '';
}

export function outwardCaption(seconds) {
  if (seconds >= .15 && seconds < 4.12) return "To see the scale of Gaia's work, we fly past Mars.";
  if (seconds >= 5.54 && seconds < 8.95) return 'Beyond the asteroid belt, Jupiter and its moons.';
  if (seconds >= 10.93 && seconds < 14.08) return 'Sunlight catches the icy rings of Saturn.';
  if (seconds >= 17.02 && seconds < 19.02) return 'Uranus turns on its side.';
  if (seconds >= 20.82 && seconds < 24.03) return 'And there is Neptune, the outermost planet.';
  if (seconds >= 24.87 && seconds < 27.1) return 'One last look back at our Sun.';
  if (seconds >= 27.32 && seconds < 29.5) return 'One star in the Milky Way.';
  return '';
}

// Speech and picture use the same local clock across all four phrases.
// Never retrace a frame when the first audio callback arrives late.
export function solarFrame(time, step, voice, wait) {
  if (wait || !step) return time;
  const elapsed = (time - 29.5) / SOLAR_RATE;
  let next = elapsed + step;
  if (Number.isFinite(voice) && elapsed < SOLAR_SECONDS) {
    const difference = voice - next;
    if (Math.abs(difference) < .75) {
      next += Math.max(-step * .12, Math.min(step * .12, difference * (1 - Math.exp(-6 * step))));
    }
  }
  return next >= SOLAR_SECONDS ? 42.2 + (next - SOLAR_SECONDS) : 29.5 + next * SOLAR_RATE;
}
