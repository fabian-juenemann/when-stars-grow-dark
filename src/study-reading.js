import { isActiveNucleus } from './stellar-surface.js';

// Reading guide for the study sample only. The descriptions follow the released
// v1.0.1 stories and diagnostics. Keep Gaia source IDs as strings, including keys.
// The detector marks a subset of visits, sometimes a small part of a longer event.
const featured = {
  '2202637663822785792': 'After four quiet years the star faded, losing far more blue light than red. A telescope on Earth caught the dip too.',
  '2036041311249996160': 'Gaia saw two similar dips, one in 2017 and one in 2018. Only the first has amber rings because the search missed the second.',
  '2055081210519927552': 'Gaia caught one dip with a flat bottom. From Earth, astronomers could see the dip coming back about every six months.',
  '1961716867821018624': 'The second dip comes a little after the halfway point in each cycle. Two stars in an oval orbit could explain that timing.',
  '2198108637988867072': 'Gaia saw just over half the usual light from this star. About four hours later the star was brighter, though still below its usual level.',
  '429787589093133824': 'Two Gaia snapshots caught this star growing fainter. A ground telescope found the same pattern roughly once a month.',
  '5241090218456161792': 'For nearly two years, an otherwise steady star kept fading and brightening. The deepest changes were in blue light.',
  '5238818180723081600': 'For almost a year, the star faded and recovered unevenly. Blue light faded more than red.',
  '1303827280792590336': 'The dips grew deeper with time. The last one held almost steady at its lowest level for several days.',
  '5869912531996629504': 'In the middle of a long spell of dimming, the star briefly regained its usual brightness. Then it faded again.',
  '6019852967002069760': 'The star faded sharply, recovered part of its light and then held steady. Look for the step after the deepest point.',
  '1990958723158994176': 'Two broad dips have strikingly flat bottoms. Did the same thing pass in front of this star twice?',
  '394778550441424256': 'This Sun-like star faded only slightly. The change stands out because its light was so steady before and afterwards.',
  '5870406212707686144': 'Blue and red light dipped together and levelled off. Something opaque crossing the star could make that shape.',
  '1825045506605748608': 'Gaia caught both sides of this dip. Between the sharp fall and rise, the star held almost the same brightness.',
  '4262901074490907776': 'A dozen measurements trace a dip with a flat bottom. Two later points hint at a repeat that the search missed.',
  '5866699071767988864': 'The dip curves down and back up like a bowl. Another, shallower dip may be hiding among the unmarked points.',
  '6069294328383249408': 'After years of steady light, the star slowly faded and grew redder. It recovered just before this record ends.',
  '5300890113229345280': 'Gaia’s measurements suggest the dip and recovery together spanned about 570 days. Blue light faded more than red.',
  '2923620629650476160': 'The star faded early in the record. More than four years of quiet measurements followed.',
  '5889475352109299840': 'A red star that usually varies gently lost a quarter of its light. The fall and recovery trace a sharp V.',
  '5924145599401009664': 'Gaia flagged a possible slow variation. A single dip after years of steady light makes that label worth checking.',
  '4468485284733308032': 'The star faded faster towards the end of the record. The last measurements leave its recovery an open question.',
  '4063864696477806848': 'In a crowded field towards the Galactic Centre, one star faded for over 600 days. Gaia caught only part of its recovery.',
  '5254339127429052672': 'Look just before and after the long dip. On both sides, the star shone a little brighter than usual.',
  '415663434513194496': 'The star’s motion changed and its light briefly dipped. Could one companion explain both clues?',
  '6239951825929022720': 'Five measurements trace a gentle dip. A change in the star’s motion raises the possibility of a companion.',
  '4056455877983713280': 'An uneven run of dips gave way to years of calm. Gaia also detected a change in the star’s motion.',
  '4659535360061544448': 'As this star faded it grew bluer. Red light fell by a larger fraction than blue light.',
  '4660733312316976512': 'This blue star spent over a thousand days below its usual brightness. The last observations still show it recovering.',
  '4660246400484964352': 'The star grew bluer each time it faded. Seeing the same colour change twice gives a clue to which light went missing.',
  '5236194299339482624': 'Three slow surges made this star brighter and redder. The peaks were uneven in height but almost evenly spaced.',
  '1997098877126219648': 'This star briefly shone brighter, especially in blue light. The rest of the record is remarkably quiet.',
  '2946383750160742400': 'The star brightened so much that its red light nearly doubled. The glow then slowly subsided.',
  '5905982354485061248': 'Gaia saw a deep dip, then caught another sharp fall 95 days later. The second fall happened between closely spaced visits.',
  '5897226531076853120': 'Three times, the star lost nearly half its light. Each drop affected blue and red light much alike.',
  '5530139524577020032': 'The star seems to flicker only during the dip. Look at how much the brightness changes between neighbouring points.',
  '419404144874927104': 'These two stars eclipse each other as they orbit. Compare their dips with the less certain cases in the study.',
  '6436057941023190784': 'A pair of faint readings resembles a planet crossing a star. Gaia lists the planet as a candidate awaiting confirmation.',
  '6056825656062924800': 'This star already has a distinctive spectrum. Bright lines in its light point to glowing gas that could help explain the dip.',
  '374971196360866816': 'A catalogue describes this blue star as small and hot. Judging by its brightness and distance, it could be much larger.',
  '5901702883442562432': 'The brightness seems to switch back and forth. The timing follows Gaia’s two viewing directions.',
  '6427641282587712128': 'Most of the red light stayed steady while the broad and blue readings fell sharply. That mismatch casts doubt on the dip.',
  '5655718492786070912': 'At first, red light barely changed as the broad reading fell. By the next visit, all three readings had dropped together.',
  '2011515845389333760': 'One ordinary reading breaks up what looks like a long dip. Look between the marked points.',
  '1441142126890054272': 'Two readings from Gaia’s first month passed a strict screening rule. The red light barely changed, a warning that the dip may be spurious.',
  '4656699616450650240': 'Two low points stand out among many steady readings. They come from the very start of Gaia’s survey.',
  '4207869727236263936': 'This apparent burst of light follows the angle of Gaia’s scan. A close neighbour can spill light into the measurement.',
  '2990849649654146688': 'Almost half the light went missing in just one pair of observations. Was it an eclipse or a measurement error?',
  '5826382969704340352': 'In the first snapshot the star was barely half as bright as usual. By the second, much of its light was back.'
};

const dr4 = 'https://gea.esac.esa.int/archive/documentation/GDR4/';
const references = {
  catalogue: ['Zenodo · Study catalogue v1.0.1', 'https://doi.org/10.5281/zenodo.25384688'],
  release: ['Zenodo · Study catalogue 2.0', 'https://doi.org/10.5281/zenodo.25581101'],
  gaia: ['ESA · How Gaia measures light', dr4 + 'Data_processing/chap_cu5pho/sec_cu5pho_intro/'],
  agn: ['ESA · Selecting active galactic nuclei', dr4 + 'Data_analysis/chap_cu7var/sec_cu7var_agn/ssec_cu7var_agn_qa.html'],
  quasar: ['NASA · How quasars shine', 'https://science.nasa.gov/mission/webb/science-overview/science-explainers/what-are-active-galactic-nuclei/'],
  blazar: ['NASA · Why jets appear so bright', 'https://science.nasa.gov/svs/fermis-five-year-view-of-the-gamma-ray-sky/'],
  distance: ['ESA · Measuring distance', 'https://www.esa.int/articles/about-us/directorates/science/gaia/how-does-gaia-study-the-milky-way'],
  rotation: ['ESA · Starspots and rotation', dr4 + 'Data_analysis/chap_cu7var/sec_cu7var_rotmod/ssec_cu7var_rotmod_intro.html'],
  flare: ['ESA · Stellar flares', dr4 + 'Data_analysis/chap_cu7var/sec_cu7var_flares/ssec_cu7var_flares_introduction.html'],
  gas: ['ESA · Gas in stellar discs (PDF)', 'https://general-tools.cosmos.esa.int/iso/meetings/siguenza/proceedings/sp511-part4.pdf#page=17'],
  outburst: ['NASA · How infalling gas adds light', 'https://science.nasa.gov/universe/stars/growth-spurt-for-a-young-star/'],
  artefact: ['ESA · Spurious signals', dr4 + 'Data_analysis/chap_cu7var/sec_cu7var_spursig/ssec_cu7var_spursig_intro.html'],
  binary: ['ESA · Eclipsing binaries', dr4 + 'Data_analysis/chap_cu4nss/sec_cu4nss_eclipsing_bin/ssec_ccu4nss_eclipsing_bin_overview.html'],
  ground: ['Caltech · ZTF data releases', 'https://www.ztf.caltech.edu/ztf-public-releases.html'],
  transit: ['NASA · Reading a transit', 'https://science.nasa.gov/citizen-science/exoplanet-watch/background/'],
  dust: ['NASA · How dust changes colour', 'https://science.nasa.gov/universe/stories/quick-reads/decoding-nebulae/'],
  lens: ['NASA · Gravitational microlensing', 'https://science.nasa.gov/mission/roman-space-telescope/microlensing/']
};

// Explanations for the alternatives offered by the study drawer. None of the
// visual choices changes the observations or constitutes a fit to these data.
const models = {
  'eclipsing-binary': ['Two orbiting stars', 'Each star can hide part of the other. The deeper dip usually comes when the hotter surface is hidden. Spectra taken around the orbit could test whether both stars are moving as expected.', 'binary'],
  'exoplanet-transit': ['A possible transit', 'A transit happens when a body crosses the face of a star. A small star can mimic a planet. Measuring how fast the host moves towards and away from Earth helps distinguish them.', 'transit'],
  'dust-disk': ['A dusty disc', 'The model places a wide band of dust across the line of sight. Fine grains scatter more blue light than red. A similar colour change can occur if a hot companion disappears behind a cooler star.', 'dust'],
  'dust-cloud': ['A passing cloud', 'A patchy cloud could block different amounts of light as it moves. Fine dust often leaves the star looking redder. The curve alone cannot place the cloud or trace its edges.', 'dust'],
  'ringed-companion': ['Rings around a companion', 'Rings seen at an angle could block light in stages. The gaps between Gaia visits leave room for other shapes. A repeat with the same sequence of steps would help test this idea.', 'transit'],
  'plateau-eclipse': ['A level floor', 'The light could stay low while an object hides a steady fraction of the star. More measurements as the dip starts and ends would help reveal the shape of the crossing.', 'transit'],
  'starspot-rotation': ['A turning star', 'A cool, dark patch could rotate into view and dim the star. Look for a similar fall on later turns. Spots can grow or fade, so the pattern may change.', 'rotation'],
  'pulsating-star': ['A changing star', 'A star can expand and contract, changing its temperature and brightness. If the cycle repeats, spectra could show the surface moving in step with the light.'],
  'be-star-envelope': ['Gas around a star', 'Gas in a disc could add light or hide part of the star, depending on the viewing angle. Bright emission lines in a spectrum could reveal whether glowing gas is present.', 'gas'],
  'brightening-outburst': ['A burst of light', 'Material falling on to a star can release energy as light. A spectrum taken during a rise could reveal hot gas and help test that explanation.', 'outburst'],
  'microlensing': ['Light bent by gravity', 'A passing mass could focus light from a more distant star. In the simplest model each colour brightens by the same fraction. Compare that prediction with the blue and red points.', 'lens'],
  'flare-star': ['A stellar flare', 'A sudden release of magnetic energy can heat gas and produce a brief flash. Closely spaced measurements would show whether the light rises sharply and fades more slowly.', 'flare'],
  'white-dwarf-debris': ['A small body falling apart', 'Pieces of a small, rocky body could cross the star one after another. Each would leave a short dip of its own. Many measurements in one night could show whether the dips change from turn to turn.', 'dust'],
  'triple-system': ['Three stars', 'Two stars could circle each other closely while a third keeps its distance. The third can hide both of them, or shift the times of their eclipses. Watching those times for years could reveal it.', 'binary'],
  'quadruple-system': ['Four stars in two pairs', 'Two pairs of stars could look like one point of light. Each pair would then add dips with a rhythm of its own. Spectra could show four sets of lines that move in pairs.', 'binary'],
  'tilting-orbit': ['An orbit that tips', 'The pull of a third star can slowly tip the orbit of a pair. Eclipses then grow deeper or shallower over the years, and can even stop. More years of measurements would test this idea.', 'binary'],
  'hot-companion': ['A hot dwarf with a gas disc', 'Gas could stream from a large star into a disc around a small, hot one. The disc can flare up or hide part of the light. A spectrum could show the glowing gas.', 'gas'],
  'dust-ring': ['A ring of dust', 'A tilted ring of dust could cover the star for months or years. Fine dust would leave the star looking redder. Warm dust also glows in infrared light, so an infrared telescope could look for it.', 'dust'],
  'worlds-collide': ['Two worlds collide', 'A crash between two rocky worlds would leave a cloud of hot dust. The cloud could cross the star and then spread along its orbit. A rise in infrared light around the time of the dip would support this idea.', 'dust'],
  'breaking-planet': ['A planet falling apart', 'A small rocky world very close to its star could lose dust into space. Its tail would hide a different amount of light on every turn. A dip that repeats on time but changes in depth would support this idea.', 'dust'],
  'comet-swarm': ['A swarm of comets', 'A group of comets with long tails could cross the star in quick succession. The dips would differ in shape and might never repeat. Only close, steady watching could catch the next group.', 'dust'],
  'artefact-epsl': ['A possible measurement effect', 'A sudden change in what reaches the detector can mimic a dip. This diagram illustrates that possibility. A repeat in another telescope would help test it.', 'artefact']
};

// For the three stars in the film, compare every offered model with the
// evidence for that particular source in showcase_50_meta.json.
const filmModels = {
  '2198108637988867072': {
    'eclipsing-binary': 'The shallower dip arrives well before halfway through the cycle. Two stars in an elongated orbit could pass in front of one another at those uneven intervals.',
    'dust-cloud': 'A single clump of dust could explain the drop Gaia saw. The ground telescope caught the same sequence again and again, which a cloud drifting past just once cannot explain.'
  },
  '2036041311249996160': {
    'dust-cloud': 'Two clouds could each block a similar amount of light. Gaps between Gaia visits make it hard to compare how long the dips lasted.',
    'ringed-companion': 'Wide rings around a companion could keep the star dim for months. A longer orbit might explain the missing repeat, but the dips alone cannot confirm the presence of rings.',
    'dust-disk': 'Two dense parts of a warped disc could pass in front of this star and then miss it for years. Looking for extra infrared light from warm dust could test this idea.'
  },
  '5300890113229345280': {
    'be-star-envelope': 'A changing layer of gas around this hot star could explain a slow fade and recovery. A spectrum showing bright lines from glowing gas would strengthen the case.',
    'dust-disk': 'A wide disc could hide part of the star for months. Close to such a luminous star, dust might get too hot to survive. The distance between disc and star matters.',
    'eclipsing-binary': 'A distant companion could take a long time to cross the star. Gaia caught only one dip, so there is no second crossing to time an orbit against.'
  }
};

const artefacts = {
  'two-fov-alternation': 'Gaia often viewed the star again 106.5 minutes later through its other telescope. The low readings favour one view, a warning that the instrument may be driving the pattern.',
  'bandpass-flux-conflict': 'The broad G measurement includes red light. Here G falls almost as far as blue light while red stays near its usual level. Check for light from another star or a measurement error.',
  'bandpass-jump-mismatch': 'One visit lacks a blue measurement. The mismatch between broad and red light changes on the very next visit, making a single eclipse hard to establish.',
  'gap-bridging': 'A reading at normal brightness between the dips rules out one continuous fade. The low points themselves still need an explanation.',
  'epsl-early-mission-glitch': 'In its first month Gaia repeatedly scanned the poles of Earth’s orbital plane. The individual detector readings here varied widely while red light stayed steady.',
  'epsl-early-mission-outlier': 'During Gaia’s first month many closely spaced visits sampled this star. Red light stayed near its usual level at the apparent dips. Two isolated points are weak evidence for eclipses.',
  'scan-angle-neighbour-blend': 'As the spacecraft turns, the light of a nearby star can overlap the target on the detector. A rise tied to the scan direction is a sign that the two sources blend together.'
};

function introduction(s, bright, artefact, nucleus) {
  // A star with a report of its own starts with the words of that report. The sentences below were written before there were reports.
  if (s.plain_en) return s.find?.ten_seconds || s.plain_en;
  if (featured[s.source_id]) return featured[s.source_id];
  // Use exactly the percentage currently shown by the app. It can change when
  // the full curve arrives, so never recalculate it from the catalogue depth.
  const metric = typeof s.headlineMetric === 'string' && /^\+?\d+(?:\.\d+)?%$/.test(s.headlineMetric)
    ? s.headlineMetric.replace(/^\+/, '') + ' ' : '';
  const change = bright ? 'more' : 'less';
  const reading = `Gaia recorded ${metric}${change} light than usual.`;
  if (nucleus) return reading + ' The light may come from the active centre of a distant galaxy.';
  if (artefact) return reading + ' Noise or a measurement error could explain the change.';
  if (s.ztf_status === 'corroborated_dip') return reading + ' A telescope on Earth also caught the dip.';
  if (s.candidate_class === 'SINGLE_EVENT_UNCONFIRMED') return reading + ' Only two closely spaced visits mark this possible dip.';
  if (s.has_acc) return reading + ' Gaia also saw a change in the star’s motion.';
  if (s.n_episodes > 1 && Number.isInteger(s.n_episodes)) {
    return reading + ` The search picked out ${s.n_episodes} separate spells of ${bright ? 'brightening' : 'dimming'}.`;
  }
  if (bright) return reading + ' Look for the points above the dashed line.';
  if (s.is_known_633) return reading + ' A published record of this star may help explain the dip.';
  if (s.colour_badge === 'bluer-when-fainter') return reading + ' Red light appears to have fallen further than blue.';
  if (s.colour_badge === 'reddened' || s.colour_badge === 'strongly-reddened') return reading + ' Blue light appears to have fallen further than red.';
  return reading + ' How closely do the blue and red points follow the dip?';
}

function curveGuide(s, real) {
  const visits = s.n_lc_epochs ?? real?.t_day?.length;
  const bright = s.event_sign === 'brightening';
  const flags = real?.flags ?? real?.marked;
  const flux = real?.flux_g;
  let marked = s.n_marked, index = -1;
  // Follow the same marked-only rule as the headline. Read every band at the
  // same visit, even when a colour is missing or another visit has a lower BP.
  if (visits > 0 && flags?.length === visits && flux?.length === visits && real.t_day?.length === visits) {
    marked = 0;
    for (let i = 0; i < visits; i++) {
      if (!(flags[i] & 1)) continue;
      marked++;
      if (!Number.isFinite(flux[i]) || !Number.isFinite(real.t_day[i])) continue;
      if (index < 0 || (bright ? flux[i] > flux[index] : flux[i] < flux[index])) index = i;
    }
  }
  const heading = Number.isInteger(visits) && visits > 0
    ? Number.isInteger(marked) && marked > 0 && marked <= visits
      ? `${marked} of ${visits} Gaia visits marked`
      : `${visits} Gaia visits`
    : 'Reading the light curve';
  if (index >= 0) {
    const value = band => Number.isFinite(band?.[index]) ? band[index] : 'missing';
    const level = bright ? 'highest' : 'lowest';
    return [heading, `Amber rings mark selected visits. On day ${real.t_day[index]}, broad G reached its ${level} marked value of ${flux[index]}. Blue BP was ${value(real.flux_bp)} and red RP was ${value(real.flux_rp)}. Each band uses 1 for the median of unmarked visits.`];
  }
  return [heading, 'Time runs to the right. Higher means brighter. White dots show overall light (G), small blue dots the blue band (BP) and red diamonds the red band (RP). Each band’s usual level is 1. Amber rings mark selected visits.'];
}

function nucleusEvidence(s) {
  const type = (s.raw || s).simbad_types;
  if (type === 'QSO') return ['A possible quasar', 'The study links this source to a quasar in the SIMBAD database. Gas falling towards a supermassive black hole can glow so brightly that it outshines all the stars in the galaxy.', 'quasar'];
  if (type === 'BLL') return ['A possible BL Lac object', 'The study links this source to a BL Lac object in the SIMBAD database. In these galaxies a jet of particles points almost straight towards Earth. Its light can vary rapidly.', 'blazar'];
  return ['An active galaxy', 'Gas falling towards a supermassive black hole at the centre of a galaxy can give off intense light. The brightness of that light can change over time.', 'quasar'];
}

function evidence(s, artefact) {
  if (artefact) {
    if (Object.hasOwn(artefacts, s.artefact_mechanism)) return ['What gave it away', artefacts[s.artefact_mechanism], 'artefact'];
    if (s.is_artefact_pixel) return ['Why the warning matters', 'A closer review of the plotted measurements flagged a likely artefact. Even a deep dip can be misleading if the colours disagree or a neighbour affects the measurement.', 'artefact'];
    const warning = s.consensus === 'both_artefact' ? 'Both AI readers flagged possible noise or an artefact.'
      : s.consensus === 'worth_vs_artefact' ? 'One AI reader flagged possible noise and the other recommended a closer look.'
      : 'An AI reader flagged possible noise or an artefact.';
    return ['Why the warning matters', warning + ' The two readers saw the same plot. A separate telescope could test whether the signal comes from the star.', 'artefact'];
  }
  const repeat = s.repeat_window;
  if (repeat?.status === 'ruled_out' && Number.isFinite(repeat.tested_period_d)) {
    return ['A missing repeat', `The dips were about ${repeat.tested_period_d} days apart. The Zwicky Transient Facility (ZTF) also saw the second dip. Later observations ruled out a steady repeat at that interval.`, 'ground'];
  }
  if (s.ztf_eb_badge && Number.isFinite(s.period_d)) {
    if (s.source_id === '2198108637988867072') {
      return ['Two dips per cycle', `The Zwicky Transient Facility (ZTF) caught dips on 18 nights. Together with the dip Gaia saw, they fit a cycle of ${s.period_d} days with two dips at uneven intervals. Spectra could test the binary model.`, 'ground'];
    }
    const clue = s.source_id === '2055081210519927552'
      ? 'If both eclipses look alike, one orbit could take twice as long.'
      : 'Spectra could test whether two stars move around each other at that rhythm.';
    return ['A second telescope', `Ground observations from the Zwicky Transient Facility (ZTF) show a pattern repeating every ${s.period_d} days. ${clue}`, 'ground'];
  }
  if (s.ztf_status === 'corroborated_dip') {
    return ['A second telescope', 'Hollow squares show observations from the Zwicky Transient Facility (ZTF) on Earth. Its filters differ from Gaia’s, so compare when the light faded. Agreement supports the dip but leaves its cause open.', 'ground'];
  }
  if (repeat?.status?.startsWith('provisional_') && Number.isFinite(repeat.period_d)) {
    return ['Will it happen again?', `The spacing suggests a possible cycle of about ${repeat.period_d} days. Predicted dates are times to check for another event. Several different cycles could fit so few events.`];
  }
  if (s.is_benchmark_only && Number.isFinite(s.period_d)) return ['A known pair', `This eclipsing binary sits outside the AI screening sample. Gaia gives its orbital period as ${s.period_d} days. Gaps between visits mean the plot can miss many eclipses.`, 'binary'];
  if (s.stageType === 'known-planet-candidate') return ['Why the planet is still a candidate', 'A dark planet and a small star can hide similar amounts of light. Measuring the motion of the host star could help tell them apart.', 'transit'];
  if (s.lmc_smc_region === 'LMC' || s.lmc_smc_region === 'SMC') {
    const cloud = s.lmc_smc_region === 'LMC' ? 'Large' : 'Small';
    return ['A distance to check', `The star lies in the direction of the ${cloud} Magellanic Cloud. The map uses the cloud’s distance. The study did not check whether the star moves with the cloud, so membership remains uncertain.`];
  }
  if (s.has_acc) return ['A clue from motion', 'Gaia tracked a change in the star’s motion across the sky. A companion could pull the star off a straight path. That alone cannot show whether it caused the brightness change.', 'binary'];
  if (s.candidate_class === 'SINGLE_EVENT_UNCONFIRMED') return ['How long did it last?', 'The gap between these two visits comes from the way Gaia scans the sky. The pair leaves the start and end of any dip unknown. A second telescope could check whether the star really faded.'];
  if (s.distUncertain || s.source_id === '5300890113229345280') return ['Why distance matters', 'Parallax is the small shift in a star’s apparent position as Gaia moves around the Sun. The distance here is uncertain, so the star’s true size and light output are hard to judge.', 'distance'];
  if (s.is_known_633) return ['A catalogue match', 'The study found this star in an existing catalogue or publication. A match identifies a source to check. It cannot by itself explain why these particular measurements changed.'];
  if (s.colour_badge === 'strongly-reddened' || s.colour_badge === 'reddened') return ['Why blue light matters', 'Fine dust often scatters blue light more strongly than red. A star behind it can look redder. Hiding a hot blue companion can have a similar effect, so colour alone cannot identify dust.', 'dust'];
  if (s.colour_badge === 'bluer-when-fainter') return ['A clue in the colour', 'If red light fades more than blue, a cooler star could be slipping behind a hotter one. Light from a nearby star can also change the apparent colour.'];
  if (s.event_sign === 'brightening') return ['Where did the extra light come from?', 'Compare the rise in blue and red light with the scatter outside the peak. A neighbour falling inside Gaia’s measuring area can also make a star look brighter.', 'artefact'];
  if (s.n_episodes > 1) return ['Does it repeat?', 'The search separated groups of low readings. A regular orbit would predict when the next dip should arrive. Gaps can hide repeats or make unrelated dips look evenly spaced.'];
  if (s.colour_badge === 'achromatic') return ['What does achromatic mean?', 'In an achromatic dip, each colour fades by the same fraction. The search also gives this label to shallow dips by default, so check the blue and red points before drawing conclusions.'];
  return ['How the star was chosen', 'Two AI readers examined the same plot to help choose stars for further study. Even if they agreed, an independent observation would still be needed to check the signal.'];
}

/** How a star with a report of its own was examined. The checks of the first catalogue do not hold for it. */
// The same pictures for a star that grew brighter. There, something that only hides light explains nothing.
const brighter = {
  'dust-cloud': 'Dust that hid part of the star could drift away or thin out. The star would then look brighter, and usually less red. The curve alone cannot show where the dust is.',
  'dust-ring': 'The disc could flare up, or a gap in it could let more starlight through. Measurements in several colours would help tell the two apart.',
  'starspot-rotation': 'Dark patches could shrink or turn out of view, and the star would look brighter. Spots grow and fade, so the pattern may change.',
  'breaking-planet': 'Pieces of a small world could fall on to the star. The star would flare up, and warm dust could stay around it. A spectrum could look for traces of rock in the star.'
};
/** What a picture of the choice shows, in a few plain words. '' for a picture without a text. */
export const pictureWords = (id, bright = false) => (bright && Object.hasOwn(brighter, id) && brighter[id]) || (Object.hasOwn(models, id) ? models[id][1] : '');

function examined(s, artefact) {
  if (artefact) return ['Why the warning matters', 'The report puts this change down to the measurement. Nothing had to happen at the star.', 'artefact'];
  return ['How the star was examined', 'One AI model examined each star with measurements from several telescopes. Separate programs calculated the main results again. No astronomer has checked them.'];
}

function illustration(s, model, bright, artefact) {
  if (artefact) return ['Reading the diagram', 'The diagram illustrates how a measurement can mislead. The plotted points come from Gaia. The line between them crosses gaps when Gaia was looking elsewhere.'];
  if (model && Object.hasOwn(models, model) && Array.isArray(s.competing_models) && s.competing_models.some(m => m?.id === model)) {
    const [label, , ref] = models[model], text = pictureWords(model, bright);
    return ['Model · ' + label, (s.plain_en ? null : filmModels[s.source_id]?.[model]) ?? text, ref];
  }
  if (s.stageType === 'known-eclipsing-binary') return ['The orbit in 3D', 'The pair is known, but its appearance here is illustrative. The animation fills the gaps between Gaia visits. The points on the graph show when Gaia actually measured the light.'];
  if (s.stageType === 'known-emission-star') return ['The gas in 3D', 'The animation explores how a disc of glowing gas might affect the light. Its orientation and structure are illustrative. Gaia’s brightness measurements alone cannot map the gas.', 'gas'];
  if (bright) return ['The glow in 3D', 'The animation illustrates the rise in light. Gaia measured the combined glow from a distance. The glowing surface and the changes between visits are imagined.'];
  return ['What the shadow means', 'The shadow illustrates how much light went missing. Gaia measured brightness at separate moments. The shape of any object, its path and the light between visits remain uncertain.'];
}

/** Read a normalised study source, optionally with its unpacked curve and selected model. */
export function studyReading(caseObj, extra = {}) {
  const s = caseObj;
  if (!s || s.isContext || typeof s.source_id !== 'string' || !/^\d+$/.test(s.source_id)
    || (s.event_sign !== 'dip' && s.event_sign !== 'brightening')) return null;
  const real = extra?.real;
  const curve = real?.t_day?.length && real.t_day.length === real.flux_g?.length && !real.markedOnly
    && (!real.source_id || real.source_id === s.source_id) ? real : null;
  const bright = s.event_sign === 'brightening';
  const artefact = s.is_artefact || s.stageType === 'instrument-artefact' || s.showcase_group === 'artefact_lesson';
  const nucleus = isActiveNucleus(s);
  const intro = introduction(s, bright, artefact, nucleus);
  const items = [curveGuide(s, curve)];
  if (nucleus) {
    items.push(nucleusEvidence(s), ['Reading the point', 'Gaia flags a possible active galactic nucleus. The point marks a direction on the sky. Its depth on the map is illustrative. The light curve alone cannot establish the cause of the change.', 'agn']);
  } else {
    items.push(s.plain_en ? examined(s, artefact) : evidence(s, artefact), illustration(s, extra?.model, bright, artefact));
  }
  if (extra?.listening && curve) {
    items.push(['Listening to the light curve', 'Higher notes mean brighter G readings. Closely spaced visits share a note, with marked readings taking priority. The rhythm follows Gaia’s visits. A pause can simply mean a gap in observations.']);
  }
  const sections = items.map(([heading, text]) => ({ heading, text }));
  // A star with a report comes from release 2.0, the others from the first catalogue.
  const refs = new Set([s.plain_en ? 'release' : 'catalogue', 'gaia']);
  for (const [, , ref] of items) if (ref) refs.add(ref);
  const sources = Array.from(refs, key => ({ label: references[key][0], url: references[key][1] }));
  return { intro, sections, sources };
}
