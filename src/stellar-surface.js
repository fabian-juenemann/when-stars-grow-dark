// Standalone, stateless stellar appearance generator. No DOM, renderer or catalogue cache.
// The catalogue describes unresolved light. Every spatial pattern belongs to the model.
const limit = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(a, b, x) {
  const t = limit((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function hashString(value) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) {
    throw new TypeError('Keep catalogue identifiers as strings');
  }
  const key = String(value ?? '0');
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) || 1;
}

// Independent channels keep the shape stable when new features are added.
function channel(seed, index) {
  let n = (seed + Math.imul(index, 0x9e3779b9)) | 0;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function table(raw, key) {
  return (';' + (raw.dr4_special_tables || '') + ';').includes(';' + key + ';') ||
    (';' + (raw.gaia_and_vsx_flags || '') + ';').includes(';dr4_' + key + ';');
}

export function isActiveNucleus(record) {
  return table(record?.raw || record || {}, 'vari_agn');
}

// Existing point palette in display-linear RGB. Write straight into a caller-owned buffer.
const POINTS = [
  [-0.40, 0.52, 0.72, 1.00], [-0.10, 0.72, 0.85, 1.00], [0.15, 0.88, 0.94, 1.00],
  [ 0.50, 0.99, 0.96, 0.88], [ 0.82, 1.00, 0.90, 0.68], [1.25, 1.00, 0.72, 0.38],
  [ 1.85, 1.00, 0.49, 0.21], [ 2.55, 0.94, 0.30, 0.16], [3.40, 0.82, 0.18, 0.14]
];

export function writeStellarPoint(record, rgb, offset = 0) {
  const colour = typeof record === 'number' ? record : (record?.raw || record)?.bp_rp;
  const bp = Number.isFinite(colour) ? limit(colour, -0.40, 3.40) : 0.90;
  let i = 1;
  while (bp > POINTS[i][0]) i++;
  const a = POINTS[i - 1], b = POINTS[i], t = (bp - a[0]) / (b[0] - a[0]);
  for (let j = 0; j < 3; j++) rgb[offset + j] = mix(a[j + 1], b[j + 1], t);
  return rgb;
}

// The app's existing approximate colour, temperature and G bolometric correction anchors.
// Extinction, metallicity and combined light from unresolved companions remain unknown.
const PM_TEMP_STOPS = [
  [-0.45, 40000, -3.60],
  [-0.37, 31000, -2.95],
  [-0.22, 16500, -1.45],
  [-0.10, 12500, -0.78],
  [-0.03,  9800, -0.22],
  [ 0.12,  8600, -0.02],
  [ 0.30,  7600,  0.06],
  [ 0.50,  6800,  0.08],
  [ 0.70,  6150,  0.07],
  [ 0.82,  5772,  0.06],
  [ 1.00,  5250,  0.02],
  [ 1.25,  4750, -0.06],
  [ 1.50,  4360, -0.18],
  [ 1.85,  3860, -0.42],
  [ 2.25,  3500, -0.82],
  [ 2.80,  3180, -1.48],
  [ 3.50,  2850, -2.40]
];

export function lookupTeffBc(bpRp) {
  const bp = Number.isFinite(bpRp) ? limit(bpRp, -0.45, 3.50) : 0.90;
  let i = 1;
  while (bp > PM_TEMP_STOPS[i][0]) i++;
  const a = PM_TEMP_STOPS[i - 1], b = PM_TEMP_STOPS[i], t = (bp - a[0]) / (b[0] - a[0]);
  return [mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

export function radiusFromMagnitude(mg, bcG, temperature) {
  if (!Number.isFinite(mg) || !Number.isFinite(temperature) || temperature <= 0) return null;
  const luminosity = 10 ** (0.4 * (4.74 - mg - bcG));
  const radius = Math.sqrt(Math.max(1e-8, luminosity)) * (5772 / temperature) ** 2;
  return Number.isFinite(radius) ? limit(radius, 0.006, 600) : null;
}

export function uncertainDistance(record) {
  const r = record?.raw || record || {};
  if (record?.distUncertain || r.distUncertain || r.has_acc || r.lmc_smc_region) return true;
  if (!('parallax' in r || 'parallax_error' in r)) return false;
  const p = r.parallax, e = r.parallax_error;
  return !(Number.isFinite(p) && Number.isFinite(e) && e > 0 && p / e >= 5);
}

export function generateStellarSurface(record = {}, options = {}) {
  const raw = record?.raw || record || {};
  const secondary = !!options.isCompanion;
  const stage = record?.stageType || raw.stageType || raw.stage_type;
  const solar = !secondary && (raw.isHome || record?.isHome || stage === 'solar-home');
  const id = solar ? 'SUN' : raw.source_id ?? record?.source_id ?? raw.id ?? record?.id;
  const seed = (hashString(id) ^ Math.imul((options.seedSalt || 0) + (secondary ? 7919 : 0), 2654435761)) >>> 0;
  const unresolved = isActiveNucleus(record);
  const observed = {
    bpRp: Number.isFinite(raw.bp_rp) ? raw.bp_rp : null,
    rotationTable: table(raw, 'vari_rotation_modulation'),
    youngCandidate: table(raw, 'vari_yso'),
    activeNucleus: unresolved,
    artefact: !!raw.is_artefact,
    distanceUncertain: uncertainDistance(record)
  };
  const bp = observed.bpRp;
  const usable = !unresolved && bp !== null;
  const absG = usable && !observed.distanceUncertain && Number.isFinite(raw.abs_g) ? raw.abs_g : null;
  const [temp, bc] = lookupTeffBc(bp);
  const estimated = {
    temperatureK: solar ? 5772 : usable ? Math.round(temp / 10) * 10 : null,
    absoluteG: solar ? 4.67 : absG,
    radiusSolar: solar ? 1 : radiusFromMagnitude(absG, bc, temp),
    ageGyr: null
  };
  // Explicit scene overrides describe a possible companion or a teaching model.
  // They never replace catalogue evidence or become measurements of the host.
  const colour = Number.isFinite(options.bpRpOverride) ? options.bpRpOverride : bp;
  const [modelTemp, modelBc] = colour === bp ? [temp, bc] : lookupTeffBc(colour);
  const override = options.absGOverride;
  const radius = override !== undefined ? radiusFromMagnitude(override, modelBc, modelTemp)
    : secondary ? null : estimated.radiusSolar;
  const type = options.forceArchetype || (secondary ? raw.companionArchetype : raw.starArchetype);
  const compact = type === 'white-dwarf' || (!secondary && (stage === 'white-dwarf-debris' ||
    (absG !== null && absG > 8.2 && bp < 1.55)));
  const radiative = compact ? 0.97 : smooth(5900, 8900, modelTemp) * 0.92;
  const logSize = Math.log10(radius ?? 1);
  const evolved = smooth(0.35, 1.48, logSize) * (1 - 0.90 * radiative);
  const giantMix = compact ? 0 : evolved;
  const cool = 1 - smooth(3600, 6400, modelTemp);
  const spotted = type === 'spotted-active' || (!secondary && (stage === 'starspot-rotation' || stage === 'flare-star'));
  const activityHint = !secondary && !observed.artefact && (observed.rotationTable || observed.youngCandidate);
  const magnetic = !unresolved && !compact && radiative < 0.55 && giantMix < 0.72;
  const activity = magnetic ? limit((spotted ? 1.05 : activityHint ? 0.72 : 0.24) +
    0.12 * cool + 0.24 * (channel(seed, 1) - 0.5) - 0.16 * giantMix, 0.09, 1.28) : 0;
  const young = observed.youngCandidate && !observed.artefact && !secondary && magnetic;
  // A larger cell subtends more of a cool giant. Unknown sizes get no giant relief.
  const grain = mix(1.54 + 0.24 * cool + 0.14 * radiative, 0.21, giantMix);
  const limb = limit(0.31 + 0.10 * radiative - 0.075 * cool - 0.065 * giantMix, 0.15, 0.44);
  const model = {
    kind: unresolved ? 'unresolved' : 'photosphere',
    seed,
    granuleScale: compact ? 2.15 : grain * (0.94 + channel(seed, 2) * 0.12),
    giantMix, radiative,
    contrast: unresolved ? 0 : compact ? 0.51 : mix(0.95 - 0.32 * radiative, 1.10, giantMix),
    flowSpeed: mix(0.75 + 0.25 * radiative, 0.20, giantMix) * (0.91 + 0.18 * channel(seed, 3)),
    rotSpeed: unresolved ? 0 : solar ? 0.036 :
      mix(0.048 + 0.046 * radiative + (young ? 0.018 : 0), 0.020, giantMix) * (0.83 + channel(seed, 4) * 0.34),
    spotActivity: activity,
    spotCount: activity ? Math.min(12, Math.round(2 + 8 * activity + channel(seed, 5))) : 0,
    spotSize: (0.46 + 0.52 * activity + (young ? 0.18 : 0)) * (0.86 + channel(seed, 6) * 0.28),
    polar: magnetic && (spotted || young || (activityHint && cool > 0.7 && channel(seed, 7) > 0.65)),
    limbRGB: [limb + 0.10, limb, limb - 0.10],
    limbCurve: 0.30 - 0.12 * radiative - 0.08 * giantMix,
    offset: [channel(seed, 8), channel(seed, 9), channel(seed, 10)],
    bulgeAmp: compact || unresolved ? 0 : 0.038 * smooth(0.55, 1.60, logSize) * (1 - radiative),
    bulgeFreq: mix(1.0, 0.20, giantMix)
  };
  return { observed, estimated, model };
}

// Optional reading for the selected source. Keep prose out of the per-point path.
const reference = {
  sun: ['NASA on spots and granules', 'https://solarscience.msfc.nasa.gov/feature1.shtml'],
  fields: ['NASA on magnetic fields and spots', 'https://science.nasa.gov/learn/heat/big-ideas/big-idea-3-1/'],
  granules: ['Granulation through the Inouye Solar Telescope', 'https://nso.edu/telescopes/dkist/first-light-full-field-movie/'],
  rotation: ['Gaia on rotational modulation', 'https://gea.esac.esa.int/archive/documentation/GDR4/Data_analysis/chap_cu7var/sec_cu7var_rotmod/ssec_cu7var_rotmod_intro.html'],
  giant: ['ALMA observations of R Doradus', 'https://www.eso.org/public/news/eso2412/'],
  types: ['NASA on types of stars', 'https://science.nasa.gov/universe/stars/types/'],
  limb: ['Stanford Solar Center on limb darkening', 'https://solar-center.stanford.edu/art/explainlyle.html']
};
const notes = {
  sun: ['sun', 'Solar telescopes show bright granules changing over minutes. Cooler magnetic spots can last for days. This model speeds up the motion and illustrates one possible pattern.'],
  remnant: ['types', 'The colour and faint absolute brightness suggest a white dwarf. This exposed stellar core slowly loses its stored heat. The smooth surface is an illustration.'],
  young: ['fields', 'Gaia lists this as a possible young star. Magnetic fields can slow the rise of hot gas and leave cooler, darker spots. The model chooses their sizes and positions.'],
  rotating: ['rotation', 'Gaia flags possible changes as the star turns. A cooler spot can dim the light as it comes into view. The model chooses the spots and the speed of rotation.'],
  extended: ['giant', 'The colour and estimated luminosity suggest a large, cool star. Hot gas can rise in broad cells, then cool and sink again. The model illustrates how these cells might change.'],
  hot: ['limb', 'The measured colour suggests a hot surface. The model darkens the edge because light arriving at a slant escapes from higher, cooler layers. Gaia measured the combined light of the disc.'],
  uncertain: ['granules', 'Gaia measured the colour, but the distance is uncertain. In the model hot gas rises in bright patches and sinks in darker lanes as it cools. The patch sizes are illustrative.'],
  dwarf: ['types', 'The colour and estimated brightness suggest a red dwarf. Rising gas carries heat towards the surface and sinks as it cools. The moving texture illustrates that flow.'],
  similar: ['sun', 'The colour and estimated size resemble the Sun’s. On the Sun, magnetic spots last much longer than the bright cells around them. The animation illustrates that difference.'],
  warm: ['granules', 'The warm tint follows Gaia’s measured colour. Dust can also redden starlight. In the model, gas cools as it spreads across each bright patch and sinks along the edges.'],
  quiet: ['granules', 'Gaia measured the combined light across the disc. Its colour guides the model. The bright patches show hot gas rising, spreading out and cooling before it sinks into darker lanes.'],
  artefact: ['limb', 'A measurement error could explain the event. The colour guides the illustration. The edge looks dimmer because light there escapes from cooler layers higher in the atmosphere.']
};

function surfaceNote(record) {
  const raw = record?.raw || record;
  if (!raw) return null;
  if (raw.isHome || record.isHome || record.stageType === 'solar-home' || raw.id === 'SUN') return notes.sun;
  // The study guide already explains these unresolved points and the evidence for an active nucleus.
  if (isActiveNucleus(record)) return null;
  if (raw.isContext || record.isContext || !Number.isFinite(raw.bp_rp)) return null;
  const { observed, estimated, model } = generateStellarSurface(record);
  if (observed.artefact) return notes.artefact;
  if (estimated.radiusSolar > 0 && estimated.radiusSolar < 0.1 && estimated.absoluteG > 8.2 && observed.bpRp < 1.55) return notes.remnant;
  if (observed.youngCandidate) return notes.young;
  if (observed.rotationTable && model.spotActivity > 0) return notes.rotating;
  if (model.radiative > 0.55) return notes.hot;
  if (observed.distanceUncertain) return notes.uncertain;
  if (estimated.radiusSolar >= 4.5 && estimated.temperatureK < 5000) return notes.extended;
  if (estimated.radiusSolar > 0 && estimated.radiusSolar < 0.85 && observed.bpRp > 1.75) return notes.dwarf;
  if (Math.abs(observed.bpRp - 0.82) < 0.10 && Math.abs(estimated.radiusSolar - 1) < 0.25) return notes.similar;
  if (observed.bpRp > 1.10) return notes.warm;
  return notes.quiet;
}

export function describeStellarSurface(record) {
  return surfaceNote(record)?.[1] || '';
}

export function stellarSurfaceSource(record) {
  const note = surfaceNote(record);
  if (!note) return null;
  const [label, url] = reference[note[0]];
  return { label, url };
}
