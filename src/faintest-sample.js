// The published event depth uses marked visits only. This separate reading
// looks across the full G curve and never changes the marks or the film.
const MARKED = 1, BLENDED = 4, MULTIPEAK = 8, GATED = 16;
const SCAN_DAYS = 0.20; // data/methods.json, spacing used for marked transits
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const positive = n => Number.isFinite(n) && n > 0;
const clean = flags => Number.isInteger(flags) && flags >= 0 && !(flags & (BLENDED | MULTIPEAK));

function interval(days) {
  // The catalogue rounds t_day to 0.001 day. Avoid suggesting second precision.
  if (days < 1) {
    const minutes = Math.round(days * 1440);
    if (!minutes) return 'less than a minute';
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min';
  }
  const n = Math.round(days * 10) / 10;
  return n + (n === 1 ? ' day' : ' days');
}

function gapText(before, after) {
  if (before && after) return 'The nearest G readings were ' + interval(before.deltaDays) +
    ' earlier and ' + interval(after.deltaDays) + ' later.';
  if (before) return 'This was the last G reading, ' + interval(before.deltaDays) + ' after the previous one.';
  if (after) return 'This was the first G reading, ' + interval(after.deltaDays) + ' before the next one.';
  return 'There are no G readings at another time.';
}

/**
 * Original row numbers are zero based. Errors use the same relative flux
 * units as G. A curve median cannot stand in for the error of one reading.
 * The two Visit neighbours are distinct published times. The additional
 * neighbours beyond 0.20 day cannot be part of the same scan pair. Neither
 * separation establishes the duration of a dip or independent confirmation.
 */
export function faintestSample(star, curve) {
  const s = star?.raw || star;
  const t = curve?.t_day, g = curve?.flux_g, flags = curve?.flags;
  if (!s || star.isContext || s.isContext || curve?.markedOnly || !t?.length || t.length !== g?.length ||
      (Number.isFinite(s.n_lc_epochs) && s.n_lc_epochs !== t.length) ||
      (s.source_id && curve.source_id && s.source_id !== curve.source_id)) return null;

  const usable = i => Number.isFinite(t[i]) && positive(g[i]);
  const bits = i => flags ? flags[i] : curve.marked?.[i] ? MARKED : 0;
  let index = -1, rawMin = Infinity, ties = 0;
  for (let i = 0; i < t.length; i++) {
    if (!usable(i)) continue;
    rawMin = Math.min(rawMin, g[i]);
    const q = bits(i);
    // Field of view and shorter detector exposure alone do not reject G.
    if (!clean(q) || g[i] >= 1) continue;
    if (index < 0 || g[i] < g[index]) {
      index = i;
      ties = 1;
    } else if (g[i] === g[index]) {
      ties++;
      // Prefer a marked reading at equal flux, then the earliest time.
      const priority = (q & MARKED) - (bits(index) & MARKED);
      if (priority > 0 || (priority === 0 && t[i] < t[index])) index = i;
    }
  }
  if (index < 0) return null;
  const day = t[index], flux = g[index], q = bits(index);
  const marked = !!(q & MARKED), gated = !!(q & GATED);
  const error = positive(curve.flux_g_err?.[index]) ? curve.flux_g_err[index] : null;
  const medianError = positive(curve.g_err_med) ? curve.g_err_med : null;
  const depthPct = Math.round((1 - flux) * 1e10) / 1e8;
  const excludedLower = rawMin < flux;
  let prev = -1, following = -1, before = -1, after = -1;
  const distance = i => Math.round(Math.abs(t[i] - day) * 1e9) / 1e9;
  for (let i = 0; i < t.length; i++) {
    if (!usable(i) || t[i] === day) continue;
    const earlier = t[i] < day;
    // Match observations.js at duplicate neighbour times, retaining the
    // last valid row there. Never move the selected minimum to another row.
    if (earlier && (before < 0 || t[i] >= t[before])) before = i;
    if (!earlier && (after < 0 || t[i] <= t[after])) after = i;
    if (distance(i) <= SCAN_DAYS || !clean(bits(i))) continue;
    if (earlier && (prev < 0 || t[i] >= t[prev])) prev = i;
    if (!earlier && (following < 0 || t[i] <= t[following])) following = i;
  }
  const neighbour = i => i < 0 ? null : { index: i, day: t[i], deltaDays: distance(i) };
  const previousVisit = neighbour(before), nextVisit = neighbour(after);

  // BJD(TDB) minus 2455197.5. This is the calendar date on Gaia's time
  // scale, not a reconstruction of the instant at the telescope in UTC.
  const dt = new Date(Date.UTC(2010, 0, 1) + day * 86400000);
  if (!Number.isFinite(dt.getTime())) return null;
  const date = dt.getUTCDate() + ' ' + MONTHS[dt.getUTCMonth()] + ' ' + dt.getUTCFullYear() +
    ' · day ' + day.toFixed(3);
  const format = n => n < 0.0001 ? n.toExponential(1) : n.toFixed(4);
  const value = format(flux) + (error ? ' ± ' + format(error) : '') + '×';
  const artefact = !!(s.is_artefact || s.is_artefact_pixel || s.is_artefact_model);
  const suspect = !!s.has_d4_or_hint || excludedLower;
  const quality = artefact ? 'artefact' : suspect ? 'caution' : 'screened';
  const bright = s.event_sign === 'brightening' || s.stage_type === 'brightening' || star.stageType === 'brightening';
  const percent = depthPct < 0.05 ? 'less than 0.1%' : +depthPct.toFixed(1) + '%';
  const summary = (marked ? 'This reading' : 'This unmarked reading') + ' was ' + percent + ' below the reference level.';
  const caution = excludedLower ? 'A lower reading was left out because images may overlap.'
    : artefact ? 'The instrument may account for the low reading.'
    : s.has_d4_or_hint ? 'A nearby source or the instrument may have affected the reading.'
    : bright ? 'The marked event is a brightening at another time.'
    : 'The gaps cannot tell us how long any dimming lasted.';
  return {
    index, day, date, flux, error, medianError, depthPct, marked, gated, ties, excludedLower,
    previous: neighbour(prev), next: neighbour(following), previousVisit, nextVisit, quality, value,
    title: excludedLower ? 'Low G reading' : 'Faintest G reading',
    summary, gaps: gapText(previousVisit, nextVisit), caution
  };
}
