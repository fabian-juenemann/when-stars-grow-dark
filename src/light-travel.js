// Distances here describe the light reaching Earth today, independent of
// the flight camera. Keep catalogue redshifts separate from map estimates.
const article = (label, id) => [label, 'https://arxiv.org/abs/' + id];
const planck = article('Planck cosmological parameters', '1807.06209');
const hogg = article('Hogg on cosmic distances and travel time', 'astro-ph/9905116');
const mcxc = ['NASA HEASARC X-ray clusters', 'https://heasarc.gsfc.nasa.gov/W3Browse/rosat/mcxc.html'];
const dwarfs = article('McConnachie, Local Group distances', '1204.1562');
const lmc = article('Eclipsing stars in the Large Cloud', '1903.08096');
const smc = article('Eclipsing stars in the Small Cloud', '2010.08754');

// Rounded distances in million light-years. For nearby objects, stellar
// distances give a better clock than treating local motion as expansion.
const nearby = {
  M31: ['Andromeda', 2.54, article('Distance to Andromeda', '1211.2638')],
  M33: ['Triangulum', 2.7, article('Cepheids in Triangulum', '2304.00037')],
  LMC: ['the Large Magellanic Cloud', .162, lmc],
  SMC: ['the Small Magellanic Cloud', .204, smc],
  M32: ['M32', 2.6, dwarfs],
  M110: ['M110', 2.7, dwarfs],
  NGC147: ['NGC 147', 2.2, dwarfs],
  NGC185: ['NGC 185', 2, dwarfs],
  SGR_D: ['the Sagittarius dwarf', .085, dwarfs],
  FORNAX_D: ['the Fornax dwarf', .48, dwarfs],
  SCULPTOR_D: ['the Sculptor dwarf', .28, dwarfs],
  CL_VIRGO: ['the Virgo Cluster', 54, article('Hubble Virgo distances', 'astro-ph/0702510')],
  CL_FORNAX: ['the Fornax Cluster', 65, article('Hubble Fornax distances', '0901.1138')],
  m87: ['M87', 55, article('Event Horizon Telescope on M87', '1906.11243')],
  condor: ['the Condor Galaxy', 210, ['NASA on NGC 6872', 'https://science.nasa.gov/svs/the-largest-known-spiral-galaxy/']]
};

// Redshifts of individual sightlines, never a mean over a large structure.
// The CL_ cluster entries follow the MCXC-I references in CLUSTERS.md.
const distant = {
  CL_CENTAURUS: ['Abell 3526', .0114],
  CL_HYDRA: ['Abell 1060', .0126],
  CL_NORMA: ['Abell 3627', .0157],
  CL_PERSEUS: ['Abell 426', .0179],
  CL_LEO: ['Abell 1367', .0214],
  CL_COMA: ['the Coma Cluster', .0231],
  CL_HERCULES: ['Abell 2151a', .0370],
  CL_SHAPLEY: ['Abell 3558 in Shapley', .0480],
  CL_HOROLOGIUM: ['Abell 3266', .0589],
  CL_CORONA_BOR: ['Abell 2065', .0723],
  CL_SLOAN: ['Abell 1750 in the Sloan Great Wall', .0852],
  CL_BULLET: ['the Bullet Cluster', .2965],
  CL_PANDORA: ["Pandora's Cluster", .3066],
  CL_MACS0717: ['MACS J0717', .5460],
  CL_NGC6505: ['the foreground galaxy NGC 6505', .04243,
    ['Euclid measurements of NGC 6505', 'https://arxiv.org/html/2502.06505v1']],
  ton618: ['TON 618', 2.219, article('Shemmer and colleagues on quasar spectra', 'astro-ph/0406559')],
  phoenixa: ['the Phoenix Cluster', .596, article('McDonald and colleagues on Phoenix', '1208.2962')],
  ic1101: ['IC 1101', .0778, ['SIMBAD measurements of IC 1101', 'https://simbad.cds.unistra.fr/simbad/sim-id?Ident=IC+1101']],
  alcyoneus: ['the host galaxy of Alcyoneus', .24674, article('Oei and colleagues on Alcyoneus', '2202.05427')],
  porphyrion: ['the host galaxy of Porphyrion', .896, article('Oei and colleagues on Porphyrion', '2411.08630')],
  quipu: ['the marked cluster in Quipu', .0335, ['CLASSIX cluster data', 'https://doi.org/10.26093/cds/vizier.36950059']],
  hercrb: ['the burst GRB 090902B', 1.822, ['NASA report on GRB 090902B', 'https://gcn.gsfc.nasa.gov/reports/report_249_1.pdf']]
};

// Flat matter and Lambda model used by the survey. Hogg, equations 15 and 30.
// c / H0 in million light-years also gives 1 / H0 in million Julian years.
const HUBBLE = (299792.458 / 67.4) * 3.26156378;
const MIN_U = 1 / Math.sqrt(7); // The late Universe approximation ends at z = 6.

function denominator(u) {
  const a = u * u;
  return Math.sqrt(.315 + .685 * a * a * a);
}

// Substitute u = 1 / sqrt(1 + z). Comoving distance integrates 2 du / E
// from u to 1, with E given above. Travel time adds the scale factor u².
function path(u, travelTime = false) {
  const h = (1 - u) / 32;
  let sum = 0;
  for (let i = 0; i <= 32; i++) {
    const x = u + i * h;
    const weight = i === 0 || i === 32 ? 1 : i % 2 ? 4 : 2;
    sum += weight * (travelTime ? x * x : 1) / denominator(x);
  }
  return (2 / 3) * HUBBLE * h * sum;
}

// Solve the distance integral only for a selected catalogue row. Start on
// the far side of the root. The positive, smooth integrand bounds the step.
function fromDistance(mly) {
  let u = Math.max(MIN_U, 1 - mly / (2 * HUBBLE));
  for (let i = 0; i < 5; i++) {
    const residual = path(u) - mly;
    if (Math.abs(residual) < 1e-8) break;
    u += residual * denominator(u) / (2 * HUBBLE);
  }
  return path(u, true);
}

const alias = { virgo: 'CL_VIRGO', virgo_core: 'CL_VIRGO', sloan: 'CL_SLOAN' };
const maxDistance = path(MIN_U);

function amount(millions, digits) {
  const rounded = Number(millions.toPrecision(digits));
  if (rounded < 1) return Math.round(rounded * 1e6).toLocaleString('en-GB');
  if (rounded < 1000) return rounded + ' million';
  return Number((rounded / 1000).toPrecision(digits)) + ' billion';
}

function card(method, time, distance, text, refs, redshift = null) {
  return {
    heading: method === 'estimate' ? 'Estimated light travel time' : 'Light travel time',
    text, time: 'About ' + time + ' years', distance: 'About ' + distance + ' light-years',
    method, redshift, sources: refs.map(([label, url]) => ({ label, url }))
  };
}

function localCard([name, mly, source]) {
  const value = amount(mly, 3);
  const detail = mly < 5
    ? 'That estimate refers to the centre. Light from the far side takes a little longer.'
    : 'At this scale the distance in light-years gives a close estimate of the travel time in years.';
  return card('local', value, value,
    'Light from ' + name + ' takes about ' + value + ' years to reach Earth. ' + detail, [source]);
}

function redshiftCard(key) {
  const [name, z, source = mcxc] = distant[key];
  const u = 1 / Math.sqrt(1 + z);
  const digits = z < .05 ? 2 : 3;
  const time = amount(path(u, true), digits);
  const distance = amount(path(u), digits);
  const first = 'Light from ' + name + ' took about ' + time + ' years to reach Earth. ';
  let second;
  if (key === 'CL_NGC6505') {
    second = "Euclid's redshift gives about " + distance + ' light-years today. The map uses an earlier survey.';
  } else if (z < .05) {
    second = 'The model puts it about ' + distance + ' light-years away today. Local motion adds uncertainty to the distance.';
  } else {
    second = 'Space expanded during the journey. The model puts the source about ' + distance + ' light-years away today.';
  }
  return card('redshift', time, distance, first + second, [source, hogg, planck], z);
}

// One named direction per card. A geometric midpoint, an empty region or an
// unidentified point cannot stand in for the emission time of one galaxy.
export function lightTravel(id) {
  if (typeof id !== 'string') return null;
  const giant = /^(?:GIANT_POS_|GIANT:|giant:)([a-z][a-z0-9]*)$/.exec(id);
  let key = giant ? giant[1] : id.replace(/^(?:case:|visit:|find:)/, '');
  if (giant && key !== 'sloan' && !Object.hasOwn(nearby, key) && !Object.hasOwn(distant, key)) return null;
  if (key.startsWith('view:')) {
    const view = /^view:([A-Z0-9_]+)(?::(?:pole|edge))?$/.exec(key);
    if (!view || !Object.hasOwn(nearby, view[1]) || view[1].startsWith('CL_')) return null;
    key = view[1];
  }
  if (key === 'lmc') {
    const both = '162,000 and 204,000';
    return card('local', both, both,
      'Light takes about 162,000 years to reach Earth from the centre of the Large Magellanic Cloud and about 204,000 years from the centre of the Small Cloud.', [lmc, smc]);
  }
  if (Object.hasOwn(alias, key)) key = alias[key];
  if (Object.hasOwn(nearby, key)) return localCard(nearby[key]);
  if (Object.hasOwn(distant, key)) return redshiftCard(key);
  return null;
}

// Pass only a row's deprojected comoving distance in million light-years.
// This approximate inverse supplies no measurement of redshift or identity.
export function estimateTravel(comovingMly) {
  if (!Number.isFinite(comovingMly) || comovingMly < .001 || comovingMly > maxDistance) return null;
  const time = amount(fromDistance(comovingMly), 2);
  const distance = amount(comovingMly, 2);
  return card('estimate', time, distance,
    'The map suggests about ' + time + ' years of light travel and a distance today of about '
    + distance + ' light-years. Both estimates use a rounded position and a model of cosmic expansion.',
    [hogg, planck]);
}
