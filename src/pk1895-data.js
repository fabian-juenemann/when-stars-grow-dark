// Data adapter, filter registry, distance rules, and compact light-curve helpers
// for the stars of release 2.0. The code for the first catalogue (1,914 screened stars and one known pair) stays for its tests.
// Every 64-bit Gaia DR4 source_id is strictly handled as a string (never Number()).

import { bpRpToRgb } from './config.js';
import { isActiveNucleus } from './stellar-surface.js';
import { sureModel } from './gaia-stars.js';
import { hasReports } from './star-facts.js';

export const OBSERVATIONAL_STAGES = new Set([
  'single-dip',
  'repeated-dips',
  'box-dip',
  'complex-dips',
  'long-fade',
  'brightening'
]);

export const OBSERVATIONAL_DIP_STAGES = new Set([
  'single-dip',
  'repeated-dips',
  'box-dip',
  'complex-dips',
  'long-fade'
]);

export const STAGE_LABELS = {
  'single-dip': 'Observed shape · single dip',
  'repeated-dips': 'Observed shape · repeated dips',
  'box-dip': 'Observed shape · flat-bottom dip',
  'complex-dips': 'Observed shape · complex dimming',
  'long-fade': 'Observed shape · long fade',
  'brightening': 'Observed shape · brightening',
  'instrument-artefact': 'Instrumental artefact',
  'known-eclipsing-binary': 'Known benchmark · eclipsing binary',
  'known-planet-candidate': 'Known benchmark · planet candidate',
  'known-emission-star': 'Known benchmark · emission-line star',
  'solar-home': 'Our home star · G2V'
};

export const MODEL_LABELS = {
  'dust-disk': 'Dusty disc / screen',
  'dust-cloud': 'Passing dust cloud',
  'ringed-companion': 'Ringed companion',
  'plateau-eclipse': 'Long flat-bottom eclipse',
  'eclipsing-binary': 'Eclipsing binary',
  'exoplanet-transit': 'Substellar / planet transit',
  'starspot-rotation': 'Rotating starspots',
  'pulsating-star': 'Pulsating star',
  'be-star-envelope': 'Circumstellar gas/dust disc',
  'brightening-outburst': 'Outburst / accretion swell',
  'microlensing': 'Gravitational microlensing',
  'flare-star': 'Stellar flare',
  'artefact-epsl': 'Instrumental artefact',
  'white-dwarf-debris': 'Disintegrating debris',
  'triple-system': 'Three stars',
  'quadruple-system': 'Four stars',
  'tilting-orbit': 'An orbit that tips',
  'hot-companion': 'Hot dwarf with a gas disc',
  'dust-ring': 'Ring of dust',
  'worlds-collide': 'Two worlds collide',
  'breaking-planet': 'A planet falling apart',
  'comet-swarm': 'A swarm of comets'
};

export const COLOUR_BADGE_META = {
  'strongly-reddened': { label: 'Strongly reddened', tone: 'red', tip: 'Blue light (BP) dropped much more than red light (RP), so the star looks redder while dimmed (consistent with fine dust scattering).' },
  'reddened': { label: 'Reddened', tone: 'amber', tip: 'Blue light (BP) dropped slightly more than red light (RP), so the star looks slightly redder while dimmed.' },
  'achromatic': { label: 'Achromatic', tone: 'neutral', tip: 'Blue, broad G, and red light faded by similar fractions, consistent with an opaque or large-grain blocker.' },
  'bluer-when-fainter': { label: 'Bluer when fainter', tone: 'blue', tip: 'Red light faded more than blue light, e.g. scattered light or a bluer companion remaining visible.' },
  'redder-when-brighter': { label: 'Redder when brighter', tone: 'amber', tip: 'Red light rose more strongly than blue light during the brightening.' },
  'bluer-when-brighter': { label: 'Bluer when brighter', tone: 'blue', tip: 'Blue light rose more strongly than red light during the brightening.' },
  'bandpass-conflict': { label: 'Bandpass conflict', tone: 'warn', tip: 'Gaia G, BP, and RP disagree sharply, pointing to an instrumental or crowding issue.' },
  'bandpass-flux-conflict': { label: 'Bandpass flux conflict', tone: 'warn', tip: 'BP/RP flux disagrees with G during the dip, pointing to a blend or calibration issue.' },
  'gap-bridge': { label: 'Gap bridge', tone: 'warn', tip: 'Spans a long observing gap rather than a resolved eclipse.' },
  'blend-artefact': { label: 'Blend artefact', tone: 'warn', tip: 'Matches scan-angle contamination from a nearby star.' }
};

export const ARTEFACT_MECH_LABELS = {
  'two-fov-alternation': 'Two-FoV alternation (106.5 min)',
  'bandpass-flux-conflict': 'Bandpass flux conflict',
  'bandpass-jump-mismatch': 'Bandpass jump mismatch',
  'gap-bridging': 'Gap bridging',
  'epsl-early-mission-glitch': 'Early-mission EPSL glitch',
  'epsl-early-mission-outlier': 'Early-mission EPSL outlier',
  'scan-angle-neighbour-blend': 'Scan-angle neighbour blend'
};

export const ZTF_STATUS_LABELS = {
  'matched_dip': 'ZTF DR24: dip matched',
  'corroborated_dip': 'ZTF DR24: dip corroborated',
  'matched_dip_no_repeat': 'ZTF DR24: matched, no repeat',
  'solved_eb': 'ZTF DR24: periodic eclipses',
  'flat_ztf': 'ZTF DR24: flat in overlap',
  'south_no_ztf': 'South sky (no ZTF coverage)',
  'not_staged_ztf': 'Not in 66-tile ZTF pilot'
};

/** The layers of the Star Map. The kinds are those of the table of the study, in its words. The numbers are counted from the loaded stars. */
const kind = (cause, label, note) => ({ key: 'kind:' + cause, label, note, pred: s => s.cause_kind === cause });
export const MAP_FILTERS = [
  { key: 'all', label: 'All', note: 'All stars that were examined one by one. Each has its Gaia light curve and a report.', pred: () => true },
  { key: 'finds', label: 'Finds', note: 'The most unusual stars, each told as a short story with its strongest doubt.', pred: s => !!s.is_showcase },
  kind('eclipsing', 'Suns in front of suns', 'Most likely two or more stars that cover each other. This is the most common cause here.'),
  kind('spots', 'Dark spots', 'Most likely dark spots that turn in and out of view with the star.'),
  kind('dust', 'Dust', 'Most likely dust that passes in front of the star.'),
  kind('gas disc', 'Disc of gas', 'Most likely a hot star that builds a disc of gas around itself.'),
  kind('pulsation', 'Swelling stars', 'Most likely a star that swells and shrinks.'),
  kind('outburst', 'Outbursts', 'Most likely an outburst. The star got brighter for a while.'),
  kind('small body', 'Small dark bodies', 'Most likely a small dark body in front of the star, for example a planet or a very small star.'),
  kind('other', 'Rare causes', 'Rare changes in or around the star, or gravity that magnifies its light.'),
  kind('undecided', 'Still open', 'No explanation was clearly better than the others.'),
  kind('measurement', 'Not the star itself', 'Here the change most likely came from the measurement, for example when the light of a neighbour slipped in.')
];

export const FILTER_BY_KEY = new Map(MAP_FILTERS.map(f => [f.key, f]));

function hashSid(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function rgbToHex(rgb) {
  const to = v => Math.max(0, Math.min(255, Math.round((v || 0) * 255))).toString(16).padStart(2, '0');
  return '#' + to(rgb[0]) + to(rgb[1]) + to(rgb[2]);
}

/** The name of a cause on a button or in a line: the one from the table of the study, else the usual one. */
export const causeName = (star, id) => star?.competing_models?.find?.(model => model.id === id)?.label_en || MODEL_LABELS[id] || id;

export function resolveStarDistance(raw) {
  const sid = String(raw.source_id || raw.id || '');
  const reg = (raw.lmc_smc_region || '').toUpperCase();
  if (reg === 'LMC') {
    return {
      distLy: 163000,
      distPc: 50000,
      distUncertain: true,
      distField: 'LMC',
      distLabel: 'Distance uncertain (LMC field)',
      distShort: 'LMC field · distance uncertain',
      distNote: 'In the direction of the Large Magellanic Cloud. The map uses the mean distance of the Cloud, about 163,000 light years. Membership is unconfirmed.'
    };
  }
  if (reg === 'SMC') {
    return {
      distLy: 200000,
      distPc: 62000,
      distUncertain: true,
      distField: 'SMC',
      distLabel: 'Distance uncertain (SMC field)',
      distShort: 'SMC field · distance uncertain',
      distNote: 'In the direction of the Small Magellanic Cloud. The map uses the mean distance of the Cloud, about 200,000 light years. Membership is unconfirmed.'
    };
  }
  // A distance from a model of the star's light, dust included. Without a sure parallax it stays uncertain, and the map says so.
  if (Number.isFinite(raw.model_distance_pc) && raw.model_distance_pc > 0) {
    const pc = raw.model_distance_pc, ly = pc * 3.26156, sure = sureModel(raw), text = `about ${(+ly.toPrecision(2)).toLocaleString('en-GB')} light years`;
    return {
      distLy: ly, distPc: pc, distUncertain: !sure, distLabel: sure ? text[0].toUpperCase() + text.slice(1) : `Distance uncertain, ${text}`, distShort: sure ? `~${(+ly.toPrecision(2)).toLocaleString('en-GB')} ly` : 'Uncertain dist.',
      distNote: sure ? 'The distance comes from a Gaia model of the star.' : 'Gaia could not measure this distance well. The place on the map comes from a model.'
    };
  }
  const plx = raw.parallax;
  const err = raw.parallax_error;
  const goodPlx = Number.isFinite(plx) && plx > 0 && Number.isFinite(err) && err > 0 && (plx / err) >= 5;
  if (!goodPlx) {
    // Deterministic placement along the true (gal_l, gal_b) line of sight only; never printed as a measured distance!
    const nominalLy = 9000 + (hashSid(sid) % 7001);
    const label = raw.has_acc
      ? 'In acceleration solution'
      : (plx == null || !Number.isFinite(plx))
        ? 'No 5-param parallax'
        : 'Uncertain distance';
    const note = raw.has_acc
      ? 'Carries a Gaia DR4 acceleration or orbital astrometric solution; naive single-star 1/parallax distance inversion is suppressed.'
      : (plx == null || !Number.isFinite(plx))
        ? 'No 5-parameter Gaia DR4 parallax reported; placed at a nominal halo depth along its true sky line of sight.'
        : 'Parallax signal-to-noise is below 5 (or non-positive); naive 1/parallax inversion is suppressed. Raw parallax is shown in Data view.';
    return {
      distLy: nominalLy,
      distPc: null,
      distUncertain: true,
      distLabel: label,
      distShort: raw.has_acc ? 'Accel. sol.' : 'Uncertain dist.',
      distNote: note
    };
  }
  const distPc = 1000 / plx;
  const distLy = distPc * 3.26156;
  const lyStr = distLy >= 1000 ? `${Math.round(distLy).toLocaleString('en-US')} ly` : `${Math.round(distLy)} ly`;
  const pcStr = distPc >= 1000 ? `${Math.round(distPc).toLocaleString('en-US')} pc` : `${Math.round(distPc)} pc`;
  return {
    distLy,
    distPc,
    distUncertain: !!raw.has_acc,
    distLabel: raw.has_acc ? `About ${lyStr} (uncertain)` : `${lyStr} (${pcStr})`,
    distShort: raw.has_acc ? 'Distance uncertain' : lyStr,
    distNote: raw.has_acc ? 'The map uses the inverse parallax. An acceleration or orbital solution makes this estimate less secure.' : ''
  };
}

// The name of a star that has a report but no headline: its cause in plain words, with a question mark unless the report is sure.
const CAUSE_TITLES = { eclipsing: 'Stars that hide each other', spots: 'Dark spots on a turning star', dust: 'Dust in front of a star', 'gas disc': 'A star with a disc of gas',
  measurement: 'A fault of the measurement', pulsation: 'A star that swells and shrinks', outburst: 'An outburst of light', 'small body': 'A small body in front of a star' };

function buildWalkableFallbackTitle(raw, stageType) {
  if (raw.plain_en) {
    if (!Object.hasOwn(CAUSE_TITLES, raw.cause_kind)) return raw.cause_kind === 'undecided' ? 'Cause still open' : 'A change of an unusual kind';
    return CAUSE_TITLES[raw.cause_kind] + (/high/.test(raw.cause_confidence) ? '' : '?');
  }
  const depthPct = Number.isFinite(raw.g_depth) ? Math.abs(raw.g_depth) * 100 : 0;
  const dur = Number.isFinite(raw.duration_min_d) ? raw.duration_min_d : 0;
  if (raw.is_artefact) return 'Flagged instrumental artefact';
  if (stageType === 'brightening' || raw.event_sign === 'brightening') {
    return depthPct >= 20 ? 'Strong brightening episode' : 'Brightening episode';
  }
  const prefix = depthPct >= 30 ? 'Deep' : depthPct >= 10 ? 'Notable' : 'Modest';
  if (dur >= 120) return `${prefix} long dimming (${Math.round(dur)} d)`;
  if ((raw.n_episodes ?? 1) >= 2) return `${prefix} repeated dips (${raw.n_episodes} ep.)`;
  return `${prefix} single dimming`;
}

function buildClassLabel(raw, meta) {
  if (raw.plain_en) return ''; // the labels below name checks of the first catalogue
  const grp = meta?.showcase_group || raw.showcase_group || '';
  if (raw.ztf_eb_badge || meta?.ztf_eb_badge) return 'Period matched in ZTF (spectroscopy pending)';
  if (grp === 'known_ref') return raw.is_benchmark_only ? 'Known benchmark (not in 1,914 screen)' : 'Known reference benchmark';
  if (grp === 'artefact_lesson') return 'Artefact lesson';
  if (grp === 'unconfirmed_corner') return 'Unconfirmed single event';
  if (raw.is_artefact) return 'Flagged artefact';
  if (raw.is_known_633) return 'Known / matched variable';
  if (raw.in_417_clean) return 'Two-model cleaner pick';
  if (raw.in_575) return 'Exploratory shortlist (575)';
  if (raw.in_804) return 'Single-model closer look';
  return 'Screened Gaia DR4 star';
}

function buildStatusBadge(raw, meta) {
  if (raw.plain_en) return '';
  const grp = meta?.showcase_group || raw.showcase_group || '';
  if (raw.is_artefact || grp === 'artefact_lesson') return 'ARTEFACT';
  if (raw.ztf_eb_badge || meta?.ztf_eb_badge) return 'ZTF PERIOD MATCH';
  if (grp === 'known_ref') return 'BENCHMARK';
  if (grp === 'unconfirmed_corner') return 'UNCONFIRMED';
  if (raw.is_known_633) return 'KNOWN';
  const pv = (raw.pixel_verdict || '').toUpperCase();
  if (pv === 'CLEAN') return 'PIXEL CLEAN';
  if (pv === 'CAVEAT') return 'PIXEL CAVEAT';
  if (raw.in_417_clean) return 'CANDIDATE';
  return 'SCREENED';
}

function sortPriority(s) {
  if (s.isShowcase) return [0, s.showcase_index ?? 99];
  const pv = s.pixel_verdict === 'CLEAN' ? 0 : s.pixel_verdict === 'CAVEAT' ? 1 : s.pixel_verdict === '' ? 2 : 3;
  if (s.in_417_clean) return [1, pv, -(s.g_depth || 0)];
  if (s.in_575) return [2, pv, -(s.g_depth || 0)];
  if (s.in_804) return [3, pv, -(s.g_depth || 0)];
  if (s.in_1281) return [4, pv, -(s.g_depth || 0)];
  if (s.is_known_633) return [5, pv, -(s.g_depth || 0)];
  return [6, pv, -(s.g_depth || 0)];
}

function comparePriority(a, b) {
  const pa = sortPriority(a), pb = sortPriority(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return a.source_id < b.source_id ? -1 : a.source_id > b.source_id ? 1 : 0;
}

export function normalizeWalkableStars(walkableJson, showcase50Arr, showcaseLcMap = null) {
  const rawList = Array.isArray(walkableJson?.stars) ? walkableJson.stars : [];
  const metaBySid = new Map();
  if (Array.isArray(showcase50Arr)) {
    for (const m of showcase50Arr) {
      const sid = String(m.source_id || m.id || '');
      if (sid) metaBySid.set(sid, m);
    }
  }

  const all = new Array(rawList.length);
  for (let i = 0; i < rawList.length; i++) {
    const r = rawList[i];
    const sid = String(r.source_id || r.id || '');
    // The second file describes the stars of the first catalogue. A star with a report brings everything itself.
    const meta = r.plain_en ? null : metaBySid.get(sid) || null;
    const isShowcase = !!(meta || r.is_showcase);
    const dist = resolveStarDistance(r);
    const possiblyExtragalactic=isActiveNucleus(r);
    if(possiblyExtragalactic){
      dist.distUncertain=true;
      dist.distLabel='Direction only';
      dist.distShort='Distance unknown';
      dist.distNote='The map depth is illustrative. This source may be outside the Milky Way.';
    }

    const stageType = meta?.stage_type
      || (r.stage_type && r.stage_type.length ? r.stage_type : null)
      || (r.is_artefact
        ? 'instrument-artefact'
        : r.event_sign === 'brightening'
          ? 'brightening'
          : ((r.n_episodes ?? 1) <= 1 ? 'single-dip' : 'repeated-dips'));

    const isBright = stageType === 'brightening' || r.event_sign === 'brightening';
    const rawDepth = Number.isFinite(r.g_depth) ? Math.abs(r.g_depth) : 0;
    const lc = showcaseLcMap?.[sid] || null;
    const markedDepth = lc ? computeMarkedDepth(lc) : rawDepth;
    const markedPeak = (isBright && lc) ? computeMarkedPeak(lc) : 0;
    // A star with a report shows the number that the report names, so it fits the words beside it. The change at the marked visit alone can be much smaller.
    const pct = (r.plain_en ? Math.abs(r.told_change ?? r.gaia_change ?? 0) : isBright ? (markedPeak || rawDepth) : (markedDepth || rawDepth)) * 100;
    const headlineMetric = pct > 0 ? `${isBright ? '+' : ''}${pct.toFixed(1)}%` : 'See curve';
    const headlineUnit = r.plain_en ? r.told_kind === 'full' ? 'Light lost at the deepest point' : r.told_kind === 'rise' ? 'Light gained at the peak' : isBright ? 'Light gained, measured by Gaia' : 'Light lost, measured by Gaia'
      : isBright ? 'Peak brightness surge (Gaia G-band)' : 'Deepest brightness dip (Gaia G-band)';

    const tFirst = Number.isFinite(r.t_first) ? r.t_first : null;
    const tLast = Number.isFinite(r.t_last) ? r.t_last : null;
    const tDeep = Number.isFinite(r.t_deep) ? r.t_deep : null;
    const eventCenterDay = tDeep ?? (tFirst != null && tLast != null ? 0.5 * (tFirst + tLast) : null);
    const eventSpanDays = (tFirst != null && tLast != null && tLast > tFirst)
      ? Math.max(20, tLast - tFirst)
      : (Number.isFinite(r.duration_min_d) && r.duration_min_d > 0 ? Math.max(20, r.duration_min_d) : 120);

    const bpRp = Number.isFinite(r.bp_rp) ? r.bp_rp : 1.05;
    const starHex = rgbToHex(bpRpToRgb(bpRp));
    const title = possiblyExtragalactic ?
      (isBright?'Brightening in a possible galaxy nucleus':'Dimming in a possible galaxy nucleus'):
      meta?.title_en || r.showcase_title || r.title_en || buildWalkableFallbackTitle(r, stageType);

    all[i] = {
      ...r,
      id: sid,
      source_id: sid,
      publicId: meta?.publicId || r.publicId || `Gaia DR4 ${sid}`,
      shortId: meta?.shortId || r.shortId || `DR4 ...${sid.slice(-6)}`,
      isShowcase,
      is_showcase: isShowcase,
      /** May its panel offer possible causes? */
      hasCauses: isShowcase || !!r.plain_en,
      coordsExact: Number.isFinite(r.gal_l) && Number.isFinite(r.gal_b),
      gal_l: r.gal_l,
      gal_b: r.gal_b,
      gal_l5: r.gal_l,
      gal_b1: r.gal_b,
      ra: r.ra_deg,
      dec: r.dec_deg,
      ...dist,
      stageType,
      stage_type: stageType,
      stageLabel: STAGE_LABELS[stageType] || 'Observed light curve',
      isObservational: OBSERVATIONAL_STAGES.has(stageType),
      showcase_index: meta?.showcase_index ?? r.showcase_index ?? null,
      map_label: r.map_label ?? null, map_order: r.map_order ?? null,
      act_vi_order: meta?.act_vi_order ?? r.act_vi_order ?? null,
      showcase_group: meta?.showcase_group || r.showcase_group || '',
      showcase_sub: meta?.showcase_sub || r.showcase_sub || '',
      ztf_eb_badge: !!(meta?.ztf_eb_badge || r.ztf_eb_badge),
      colour_badge: meta?.colour_badge || r.colour_badge || '',
      artefact_mechanism: meta?.artefact_mechanism || r.artefact_mechanism || '',
      lay_hook_en: meta?.lay_hook_en || '',
      falsification_en: meta?.falsification_en || '',
      post_cutoff_note_en: meta?.post_cutoff_note_en || '',
      repeat_window: meta?.repeat_window || null,
      competing_models: meta?.competing_models ?? r.competing_models ?? [],
      ztf_status: meta?.ztf_status || r.ztf_status || '',
      shortName: title,
      title,
      title_en: title,
      classLabel: buildClassLabel(r, meta),
      statusBadge: buildStatusBadge(r, meta),
      headlineMetric,
      headlineUnit,
      markedDepth,
      markedPeak,
      g_depth: rawDepth,
      bp_rp: r.bp_rp,
      starHex,
      inShortlist: !!r.in_575,
      known: !!r.is_known_633,
      t_first_marked: tFirst,
      t_last_marked: tLast,
      eventCenterDay,
      eventSpanDays,
      summary: meta?.lay_hook_en || r.neon_note || r.opus_note || '',
      narration: ''
    };
  }

  all.sort(comparePriority);
  const showcase50 = all.filter(s => s.isShowcase).sort((a, b) => (a.showcase_index ?? 99) - (b.showcase_index ?? 99));
  const walkableRest = all.filter(s => !s.isShowcase);
  return { showcase50, walkableRest, all1915: all };
}

export function unpackCompactLc(entry) {
  if (!entry || !Array.isArray(entry.lc)) return null;
  const n = entry.lc.length;
  const t_day = new Array(n);
  const flux_g = new Array(n);
  const flux_bp = new Array(n);
  const flux_rp = new Array(n);
  const marked = new Array(n);
  const fov = new Array(n);
  const flags = new Array(n);
  for (let i = 0; i < n; i++) {
    const row = entry.lc[i];
    const fl = row[4] | 0;
    t_day[i] = row[0];
    flux_g[i] = row[1];
    flux_bp[i] = row[2];
    flux_rp[i] = row[3];
    flags[i] = fl;
    marked[i] = (fl & 1) ? 1 : 0;
    fov[i] = (fl & 2) ? 2 : 1;
  }
  return {
    source_id: String(entry.source_id || ''),
    t_day,
    flux_g,
    flux_bp,
    flux_rp,
    marked,
    fov,
    flags,
    g_err_med: Number.isFinite(entry.g_err_med) ? entry.g_err_med : null,
    base_mad: Number.isFinite(entry.base_mad) ? entry.base_mad : null,
    isCompact: true
  };
}

// Strict marked-only depth rule (pk1895): depth = clamp(1 - min(g_rel where (flags & 1) === 1), 0, 1).
export function computeMarkedDepth(real) {
  if (!real || !Array.isArray(real.flux_g)) return 0;
  let minG = Infinity;
  let count = 0;
  const flArr = real.flags;
  const mkArr = real.marked;
  for (let i = 0; i < real.flux_g.length; i++) {
    const isMk = flArr ? ((flArr[i] & 1) === 1) : (mkArr ? !!mkArr[i] : false);
    if (!isMk) continue;
    const g = real.flux_g[i];
    if (!Number.isFinite(g)) continue;
    count++;
    if (g < minG) minG = g;
  }
  if (!count || !Number.isFinite(minG)) return 0;
  return Math.max(0, Math.min(1, 1 - minG));
}

// Strict marked-only brightening peak: max(g_rel - 1 where (flags & 1) === 1).
export function computeMarkedPeak(real) {
  if (!real || !Array.isArray(real.flux_g)) return 0;
  let maxG = -Infinity;
  let count = 0;
  const flArr = real.flags;
  const mkArr = real.marked;
  for (let i = 0; i < real.flux_g.length; i++) {
    const isMk = flArr ? ((flArr[i] & 1) === 1) : (mkArr ? !!mkArr[i] : false);
    if (!isMk) continue;
    const g = real.flux_g[i];
    if (!Number.isFinite(g)) continue;
    count++;
    if (g > maxG) maxG = g;
  }
  if (!count || !Number.isFinite(maxG) || maxG <= 1) return 0;
  return maxG - 1;
}

// Exact pk1895 spec §2.2 colour-badge classifier from marked transits with finite G, BP, and RP.
export function computeColourBadgeFromLc(real, eventSign = 'dip') {
  if (!real || !Array.isArray(real.flux_g)) return '';
  let bestI = -1;
  for (let i = 0; i < real.flux_g.length; i++) {
    const isMk = real.flags ? ((real.flags[i] & 1) === 1) : (real.marked ? !!real.marked[i] : false);
    const g = real.flux_g[i];
    const bp = real.flux_bp?.[i];
    const rp = real.flux_rp?.[i];
    if (!isMk || !Number.isFinite(g) || !Number.isFinite(bp) || !Number.isFinite(rp)) continue;
    if (bestI < 0 || (eventSign === 'brightening' ? g > real.flux_g[bestI] : g < real.flux_g[bestI])) {
      bestI = i;
    }
  }
  if (bestI < 0) return '';
  const g = real.flux_g[bestI];
  const bp = real.flux_bp[bestI];
  const rp = real.flux_rp[bestI];
  if (eventSign === 'brightening') {
    return rp > bp ? 'redder-when-brighter' : 'bluer-when-brighter';
  }
  if (1 - g < 0.04) return 'achromatic';
  const dBp = 1 - bp;
  const dRp = 1 - rp;
  if (dRp <= 0.002 && dBp > 0.02) return 'strongly-reddened';
  if (dBp <= 0.002 && dRp > 0.02) return 'bluer-when-fainter';
  if (dRp <= 0.002 || dBp <= 0.002) return 'achromatic';
  const ratio = dBp / dRp;
  if (ratio >= 2.40) return 'strongly-reddened';
  if (ratio >= 1.15) return 'reddened';
  if (ratio < 0.85) return 'bluer-when-fainter';
  return 'achromatic';
}

export function formatZtfOverlay(entry) {
  if (!entry || !Array.isArray(entry.pts)) return null;
  const points = new Array(entry.pts.length);
  for (let i = 0; i < entry.pts.length; i++) {
    const p = entry.pts[i];
    points[i] = {
      t: p[0],
      mjd: p[1],
      band: p[2],
      dmag: p[3],
      err: p[4],
      n_obs: p[5],
      flux: Math.pow(10, -0.4 * p[3])
    };
  }
  return { ...entry, points };
}

export function gaiaDayToUtc(tDay) {
  if (!Number.isFinite(tDay)) return '';
  // Epoch origin of release 2.0: BJD(TDB) 2455197.5 = 2010-01-01T00:00:00 (approximate UTC to ~1 min)
  const ms = Date.UTC(2010, 0, 1) + tDay * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

/** The stops of the guided tour: the first ten finds of the study, or the ten stars of the first catalogue. */
export function tourStops(stars) {
  if (!hasReports(stars)) return GUIDED_TOUR_10;
  return stars.filter(s => s.isShowcase && s.showcase_index > 0).sort((a, b) => a.showcase_index - b.showcase_index).slice(0, 10)
    .map(s => ({ sid: s.id, tag: '', hint: s.shortName }));
}

// Curated 10-stop Guided Highlights Tour spanning all 4 showcase groups for first-time visitors.
export const GUIDED_TOUR_10 = [
  { sid: '2202637663822785792', tag: 'Stop 1 · ZTF Match', hint: 'A 300-day reddened dip with a flat 150-day floor, backed up by a ground telescope.' },
  { sid: '2036041311249996160', tag: 'Stop 2 · Open Mystery', hint: 'Gaia saw two dips of about 3%. ZTF saw the second too, but 1,360 later observations ruled out a steady repeat every 455 days.' },
  { sid: '6069294328383249408', tag: 'Stop 3 · Classic Fade', hint: 'A smooth, textbook eight-month reddened dimming with an unknown blocker.' },
  { sid: '2055081210519927552', tag: 'Stop 4 · Clockwork EB', hint: 'Solved by ZTF: periodic eclipses every 189.55 days with 2027 next windows.' },
  { sid: '1990958723158994176', tag: 'Stop 5 · Twin Basins', hint: 'Two wide flat-bottomed drops separated by hundreds of quiet days.' },
  { sid: '2946383750160742400', tag: 'Stop 6 · Brightening', hint: 'Not a dip at all: a +76% reddening surge with no occulter silhouette.' },
  { sid: '4659535360061544448', tag: 'Stop 7 · Outside Milky Way', hint: 'In the Large Magellanic Cloud footprint (~163,000 ly away), bluer when fainter.' },
  { sid: '5241090218456161792', tag: 'Stop 8 · Complex Dips', hint: '650 days of jagged, multi-trough dimming.' },
  { sid: '5901702883442562432', tag: 'Stop 9 · Artefact Lesson', hint: 'How Gaia fools the eye: snapping every 106.5 minutes between its two telescopes.' },
  { sid: '2990849649654146688', tag: 'Stop 10 · Honest Corner', hint: 'A 45% drop in a single 106.5-minute scan pair: maybe real, maybe a glitch.' }
];
