// HUD, Interactive Retina Light-Curve Canvas, List of Stars, Case Inspector Drawer,
// Projected 3D Star Pins, Methods Dialog, and Transport Controls.

import { REPORT_NOTE, filmRows, hasReports, passesInFront, reportWords, reportedBefore, starFacts } from './star-facts.js';
import { pictureWords } from './study-reading.js';
import { createExploreGuide } from './explore-guide.js';
import { flightKey, keyLetters } from './flight-keys.js';
import { SOLAR_LINE, OUTWARD_LINE, OUTWARD_START, OUTWARD_RATE, solarElapsed, solarCaption, outwardCaption } from './solar-clock.js';
import { placeHomePointer } from './home-pointer.js';
import { SITE, FEATURES, KM_PER_SEC_C, formatClock, formatDistance, formatSpeed, formatGaiaDate, fmtInt } from './config.js';
import { createCurveTools } from './curve-tools.js';
import { closestVisit } from './observations.js';
import { isActiveNucleus } from './stellar-surface.js';
import { createStarIndex } from './star-index.js';
import { createDestinations } from './destinations.js';
import { openGalaxyCatalogue } from './chart-controls.js';
import { createEvidence } from './evidence.js';
import { createCentreView } from './centre-view.js';
import { createExplorePins } from './explore-pins.js';
import { createStoryNames } from './story-names.js';
import { createStoryWalk } from './story-walk.js';
import { createInfographics } from './infographics.js';
import { bindDisplayMode } from './display-mode.js';
import { createHrDiagram } from './hr-diagram.js';
import { buildMethodsChartsHtml } from './methods-charts.js';
import { ESA_CONTEXT, SUN_LANDMARK, ALPHA_CEN_LANDMARK, alphaCenPlace } from './esa-context.js';
import { ESA_MEMBERS } from './esa-tribute.js';
import { DEEP_SKY_NEBULAE } from './scene-nebulae.js';
import { GALAXY_FIELDS } from './galaxy-observation.js';
import { LENS_FIELDS } from './lens-observation.js';
import { PLANCK_FIELD } from './planck-field.js';
import { SOLAR_INFO, SOLAR_PLANET_ORDER, COSMIC_CARD_ORDER, COSMIC_CARD_SET } from './solar-info.js';
import { bindJupiterView, bindVenusView, missingNote } from './planet-views.js';
import { SCALE_GIANTS_LIST, SCALE_GIANTS_LANDMARK } from './stage-scale-giants.js';
import {
  FILTER_BY_KEY, MAP_FILTERS, OBSERVATIONAL_DIP_STAGES, STAGE_LABELS, MODEL_LABELS, causeName,
  COLOUR_BADGE_META, ARTEFACT_MECH_LABELS, ZTF_STATUS_LABELS, gaiaDayToUtc
} from './pk1895-data.js';
import { IMAGE_LIMIT, caseEvidence, nebulaEvidence, secondEvidence, solarEvidence } from './evidence-class.js';
import { estimateStarPhysics, setGlobalStarFilter, getGlobalStarFilter } from './star-assets.js';
import { ensureSunCorona, sunCoronaSource, sunImageState } from './sun-corona.js';
import { createProximaViews, proximaWords } from './proxima-card.js';
import { getShownProximaView, proximaClimateState } from './proxima-climate.js';
import { createJudge } from './judge.js';

// Archive labels arrive in capitals. The panels show them as ordinary words.
const TELEMETRY_LABELS = {
  DISTANCE: 'Distance', 'FROM SUN': 'From the Sun', 'FROM EARTH': 'From Earth', 'FROM CENTER': 'From the centre',
  'TO SUN': 'To the Sun', 'TO EARTH': 'To Earth', 'TO MILKY WAY': 'To the Milky Way',
  VIEW: 'View', 'VIEW DIST': 'View distance', 'CAMERA DIST': 'Camera distance', 'MAP RADIUS': 'Map radius', SURVEY: 'Survey'
};
const plainLabel = text => /^[A-Z][A-Z :-]+$/.test(text)
  ? (text[0] + text.slice(1).toLowerCase()).replace(/\bztf\b/gi, 'ZTF') : text.replace(/: [A-Z]+$/, m => m.toLowerCase());

function escHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// One element with its class and content. Whatever comes from the data stays plain text.
function made(tag, className, ...content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...content);
  return node;
}

// Keep the archive wording intact wherever an image is shown. These links
// use the fixed release records in telescope-fields.js and the maps below.
function imageLink(url, text, purpose, className = '') {
  const title = purpose + ' (opens in a new tab)';
  return `<a class="${className}" href="${escHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escHtml(title)}" aria-label="${escHtml(text + ', ' + title)}">${escHtml(text)}</a>`;
}

function telescopeCredit(field, view) {
  const name = field.publicId;
  const source = imageLink(field.source, field.credit, 'Image source for ' + name, 'credit-source');
  const licence = imageLink(field.licenceUrl, field.licence, 'Image licence for ' + name);
  const links = [];
  if (field.rightsUrl !== field.licenceUrl) links.push(imageLink(field.rightsUrl, 'Usage terms', name));
  if (field.bandSource !== field.source) links.push(imageLink(field.bandSource, 'Filters', name));
  if (view === 'methods') links.push(imageLink(field.archiveSource, 'NASA record', name));
  const terms = links.length ? `<div class="credit-links">${links.join('')}</div>` : '';
  const byline = `<div class="credit-line">${source} <span aria-hidden="true">·</span> ${licence}</div>`;
  const filters = `<p>${escHtml(field.bands)}</p>` + (field.bandNote ? `<p>${escHtml(field.bandNote)}</p>` : '');
  if (view === 'methods') return `<li><strong>${escHtml(name)}</strong>${byline}${filters}${terms}</li>`;
  const notes = `${filters}<p>${escHtml(field.changes)}</p>${terms}`;
  if (view === 'card') return `${byline}<details><summary>Image notes</summary>${notes}</details>`;
  return `<strong>${escHtml(name)}</strong>${byline}${notes}`;
}

const CENTRE_PAPERS = [
  ['GRAVITY Collaboration 2024', 'https://arxiv.org/abs/2409.12261'],
  ['K. Abd El Dayem and colleagues 2026', 'https://arxiv.org/abs/2607.12664'],
  ['S. von Fellenberg and colleagues 2022', 'https://arxiv.org/abs/2205.07595']
];

function mapCredits() {
  const nasa = imageLink('https://science.nasa.gov/svs/deep-star-maps-2020/',
    'NASA Goddard Scientific Visualization Studio, Ernie Wright (USRA)', 'Deep Star Maps 2020', 'credit-source');
  const nasaUse = imageLink('https://www.nasa.gov/nasa-brand-center/images-and-media/', 'NASA media guidelines', 'Deep Star Maps 2020');
  const planck = imageLink('https://www.esa.int/media/planck-s-view-of-the-cosmic-microwave-background',
    '© ESA/Planck Collaboration', 'Planck temperature map', 'credit-source');
  const esaUse = imageLink('https://www.esa.int/terms-and-conditions/terms-and-conditions-for-images-and-videos',
    'ESA Standard Licence', 'Planck temperature map');
  const opal = imageLink('https://esahubble.org/images/heic1914b/',
    'NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley)',
    'Hubble map of Jupiter', 'credit-source');
  const poles = imageLink('https://www.solarsystemscope.com/textures/', 'Solar System Scope', 'Source of the polar detail');
  const cc = imageLink('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0', 'Jupiter map and polar detail');
  const by = purpose => imageLink('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0', purpose);
  const hubbleUse = imageLink('https://esahubble.org/copyright/', 'Hubble usage terms', 'Jupiter map');
  return `<ul class="credit-images">
    <li><strong>Deep Star Maps 2020</strong>
      ${nasa} · ${nasaUse}
      <p>The Galactic sky uses a spherical map and six cube faces converted to WebP. The source catalogues include Hipparcos 2, Tycho 2 and Gaia DR2 (Gaia team/ESA).</p>
    </li>
    <li><strong>Planck · Cosmic microwave background, 2018</strong>
      ${planck} · ${esaUse}
      <p>The display softens and recolours the temperature map on a sphere at a compressed distance. Commercial reuse requires separate authorisation from ESA.</p>
    </li>
    <li><strong>Jupiter · Hubble OPAL, 2019</strong>
      ${opal} · ${cc}
      <p>The resized maps blend polar detail from ${poles} and Cassini into the Hubble view. Cloud motion is illustrative.</p>
      ${hubbleUse}
    </li>
    <li><strong>Jupiter · Cassini and Juno</strong>
      ${imageLink('https://www.planetary.org/space-images/merged-cassini-and-juno', 'NASA/JPL-Caltech/SSI/SwRI/MSSS/ASI/INAF/JIRAM/Björn Jónsson', 'Cassini and Juno map of Jupiter', 'credit-source')} · ${imageLink('https://creativecommons.org/licenses/by/3.0/', 'CC BY 3.0', 'Cassini and Juno map of Jupiter')}
      <p>Cassini images of December 2000, with poles from later Juno passes. Resized, contrast raised in the view. ${imageLink('./PLANET-IMAGERY.md', 'How the maps were prepared', 'Cassini and Juno map of Jupiter')}</p>
    </li>
    <li><strong>Mars · Measured heights</strong>
      ${imageLink('https://pds-geosciences.wustl.edu/missions/mgs/megdr.html', 'NASA/JPL/GSFC, Mars Global Surveyor, MOLA Science Team', 'Height map of Mars', 'credit-source')}
      <p>Resized and packed. The heights shape the ground and cast its shadows at their true scale.</p>
    </li>
    <li><strong>Moon · Measured heights</strong>
      ${imageLink('https://science.nasa.gov/svs/cgi-moon-kit/', 'NASA Goddard Scientific Visualization Studio, Ernie Wright (USRA), LOLA team', 'Height map of the Moon', 'credit-source')}
      <p>Resized and packed. The heights shape the ground and cast its shadows at their true scale.</p>
    </li>
    <li><strong>Earth · Clouds, mainly 20 March 2026</strong>
      ${imageLink('https://doi.org/10.5067/VIIRS/CLDPROP_L2_VIIRS_NOAA20.011', 'NASA VIIRS Atmosphere SIPS, distributed by NASA LAADS DAAC', 'Cloud measurements by the NOAA-20 satellite', 'credit-source')}
      <p>Cloud thickness converted to reflected light. Small gaps and both poles filled in. Imagery provided by ${imageLink('https://gibs.earthdata.nasa.gov/', 'Global Imagery Browse Services (GIBS)', 'Imagery services of NASA')}, part of the Earth Science Data and Information System (ESDIS) of NASA. ${imageLink('./PLANET-IMAGERY.md', 'How the map was prepared', 'Cloud map of Earth')}</p>
    </li>
    <li><strong>Uranus and Neptune · Hubble OPAL</strong>
      ${imageLink('https://doi.org/10.17909/T9G593', 'NASA, ESA, A.A. Simon, M.H. Wong', 'Hubble maps of Uranus and Neptune', 'credit-source')} · ${by('Maps of Uranus and Neptune')}
      <p>Three filters converted to visible colour. Joins softened and latitudes out of view filled in. ${imageLink('./PLANET-IMAGERY.md', 'How the maps were prepared', 'Planet maps')}</p>
    </li>
    <li><strong>Venus · Clouds in ultraviolet light</strong>
      ${imageLink('https://doi.org/10.17597/isas.darts/vco-00016', 'ISAS/JAXA, S. Murakami, K. Ogohara, M. Takagi, H. Kashimura, M. Yamada, T. Kouyama, T. Horinouchi and T. Imamura', 'Akatsuki cloud map of Venus', 'credit-source')} · ${by('Akatsuki cloud map')}
      <p>Ten images from Akatsuki joined into one map. The areas near the poles are filled in.</p>
    </li>
    <li><strong>Venus · Ground by radar</strong>
      ${imageLink('https://astrogeology.usgs.gov/search/map/venus_magellan_global_c3_mdir_synthetic_color_mosaic_4641m', 'NASA, JPL, USGS Astrogeology Science Center', 'Magellan radar map of Venus', 'credit-source')}
      <p>Resized. The colour is simulated and does not show the ground as the eye would see it.</p>
    </li>
    <li><strong>Saturn · Rings by Cassini and Voyager</strong>
      ${imageLink('https://pds-rings.seti.org/', 'NASA/JPL-Caltech, Cassini UVIS and Voyager ISS teams, PDS Ring-Moon Systems Node', 'Measured profiles of the rings of Saturn', 'credit-source')}
      <p>One star occultation and two brightness profiles averaged over 4,096 steps. A light law carries them on to other angles. The tint is an approximation.</p>
    </li>
    <li><strong>Colours of the stars</strong>
      ${imageLink('https://www.cosmos.esa.int/web/gaia/dr3', 'ESA/Gaia/DPAC, Gaia Data Release 3', 'Spectra behind the star colours', 'credit-source')} · ${imageLink('https://creativecommons.org/licenses/by-nc/3.0/igo/', 'CC BY-NC 3.0 IGO', 'Gaia spectra')}
      <p>Measured from spectra by Gaia, also for Alpha Centauri and in Size Comparisons. Each colour is the median of many stars with the same colour index. ${imageLink('./STELLAR-SURFACES.md', 'How the colours were measured', 'Star colours')}</p>
    </li>
    <li><strong>Sun · Surface, spring 2024</strong>
      ${imageLink('https://sdo.gsfc.nasa.gov/data/rules.php', 'Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams', 'Images of the Sun', 'credit-source')}
      <p>Joined from 120 images and converted to relative brightness. ${imageLink('./STELLAR-SURFACES.md', 'How the maps were prepared', 'Maps of the Sun')}</p>
    </li>
    <li><strong>Sun · Corona, eclipse of 8 April 2024</strong>
      ${imageLink('https://astro4edu.org/resources/media/ve826f38D945/', 'Carolin Liefke, Solar corona', 'Photograph of the solar corona', 'credit-source')} · ${by('Photograph of the solar corona')}
      <p>Unwrapped around the Sun and divided by the mean of each ring. Dust, stars and grain removed. Prominences separated by colour.</p>
    </li>
  </ul>`;
}

function buildCredits(credits) {
  const section = document.createElement('section');
  section.id = 'm-credits';
  section.className = 'm-credits';
  section.tabIndex = -1;
  section.setAttribute('aria-labelledby', 'credit-heading');
  // Replace the two older plain-text image notes with the linked map records.
  const project = (credits || []).filter(line => !/^(All-sky Milky Way backdrop|Observable-universe horizon shell):/.test(line));
  section.innerHTML = `
    <h3 id="credit-heading">Image credits and licences</h3>
    ${mapCredits()}
    <h4>Music</h4>
    <p>The original piano and strings return throughout the film.
      ${imageLink('./SCORE.md','About the music','Music credits')}</p>
    <h4>Galaxies and last scattering</h4>
    <ul class="credit-images">
      <li><strong>DESI Data Release 1</strong>
        ${imageLink('https://data.desi.lbl.gov/doc/releases/dr1/#large-scale-structure-catalogs','Bright Galaxy Survey','DESI DR1','credit-source')} · ${imageLink('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0','DESI terms')}
        <p>300,017 redshifts and galaxy colours from two survey regions. Positions use compressed distances. The colours are measured and corrected for redshift with the galaxy spectra of ${imageLink('https://doi.org/10.17909/t9-5bxk-dh29','Brown et al. (2014), MAST','Galaxy spectra')}, ${imageLink('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0','Galaxy spectra')}. ${imageLink('./DESI.md','Selection and full acknowledgements','DESI acknowledgements')}</p></li>
      <li><strong>Magellanic Clouds, Andromeda and Triangulum</strong>
        ${imageLink('https://www.cosmos.esa.int/web/gaia/dr3','ESA/Gaia/DPAC, DR3','Gaia DR3','credit-source')} · ${imageLink('https://creativecommons.org/licenses/by-nc/3.0/igo/','CC BY-NC 3.0 IGO','Gaia terms')}
        <p>Light, dust and stars follow measured maps from Gaia, WISE and GALEX. The depth is reconstructed. WISE is a joint project of UCLA and JPL/Caltech, funded by NASA. GALEX: NASA/JPL-Caltech/GALEX, MAST at STScI. ${imageLink('./LOCAL-GROUP.md','Sources and limits','Measured neighbour galaxies')}</p></li>
      <li><strong>Nearby galaxies</strong>
        ${imageLink('https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html','2MASS Redshift Survey','2MRS catalogue','credit-source')}
        <p>The outlines of resolved galaxies use near-infrared measurements where available. Their depth and visible colours are modelled. ${imageLink('./2MRS-SHAPES.md','How the shapes were chosen','Measured galaxy shapes')}</p></li>
      <li><strong>Photographs of galaxies</strong>
        ${imageLink('https://www.legacysurvey.org/acknowledgment/','Legacy Surveys / D. Lang (Perimeter Institute)','DESI Legacy Imaging Surveys','credit-source')} · ${imageLink('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0','Galaxy photographs')}
        <p>Cut out, turned and scaled. A heuristic clean-up of stars in front can leave a star or replace a real star cluster. Brightness and colour were adjusted. In about one picture in five the red light is an estimate from the other two colours. The tilt away from the view on Earth is a reconstruction. ${imageLink('./GALAXY-PHOTOS.md','How the photographs were prepared','Galaxy photographs')}</p></li>
      <li><strong>Planck SMICA</strong>
        ${imageLink(PLANCK_FIELD.sourcePage,PLANCK_FIELD.credit,'Planck SMICA map','credit-source')} · ${imageLink(PLANCK_FIELD.licence,'CC BY-NC 3.0 IGO','Planck measurements')}
        <p>The measured patch contains 16,384 temperature samples. Its colours use a fixed temperature scale. ${imageLink('./PLANCK-FIELD.md','Read about this field','Planck patch')}</p></li>
    </ul>
    <h4>Star orbits and climate models</h4>
    <ul class="credit-images">
      <li><strong>Star orbits around Sagittarius A*</strong>
        ${CENTRE_PAPERS.map(([text, url]) => imageLink(url, text, 'Published star orbits', 'credit-source')).join(' · ')} · ${imageLink('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0','Star orbit papers')}
        <p>Positions are calculated from the published orbits. Some orbit sizes are derived from the periods. ${imageLink('./BLACK-HOLES.md','Units and limits','Star orbits')}</p></li>
      <li><strong>Possible climates of Proxima b</strong>
        ${imageLink('https://data.giss.nasa.gov/rocke3d/maps/','NExSS ROCKE-3D project, NASA GISS','Climate maps of Proxima b','credit-source')} · ${imageLink('https://doi.org/10.1089/ast.2017.1760','Del Genio et al. 2019','The simulations')} · ${imageLink('https://doi.org/10.3847/1538-4365/aa7a06','Way et al. 2017','The climate model')}
        <p>A hypothesis from two published simulations. Five fields selected, the point of land at the south pole replaced and the brightness of the ice derived. ${imageLink('./ALPHA-CENTAURI.md','Processing and limits','Climate maps')}</p></li>
    </ul>
    <h4>Comparing nearby galaxies</h4>
    <ul class="credit-images">${GALAXY_FIELDS.map(f => `<li><strong>${escHtml(f.publicId)}</strong>
      ${imageLink(f.source, f.credit, f.publicId, 'credit-source')} · ${imageLink(f.licenceUrl, f.licence, f.publicId)}
      <p>${escHtml(f.changes)}</p></li>`).join('')}</ul>
    <p>${imageLink('./GALAXY-OBSERVATION.md', 'Image alignment', 'Galaxy comparisons')} ·
      ${imageLink('./LIGHT-TRAVEL.md', 'Light travel time', 'Distances')} ·
      ${imageLink('./Solar-Passage.md', 'The route past the planets', 'Solar System')}</p>
    <h4>Gravitational lenses</h4>
    <ul class="credit-images">${LENS_FIELDS.map(f=>`<li><strong>${escHtml(f.publicId)}</strong>
      ${imageLink(f.source,f.credit,f.publicId,'credit-source')} · ${imageLink(f.licenceUrl,f.licence,f.publicId)}
      <p>${escHtml(f.changes)} ${imageLink(f.studyUrl,f.study,f.publicId)}</p></li>`).join('')}</ul>
    <h4>Telescope images</h4>
    <p>${escHtml(DEEP_SKY_NEBULAE[0].changes)}</p>
    <ul class="credit-images">${DEEP_SKY_NEBULAE.map(field => telescopeCredit(field, 'methods')).join('')}</ul>
    ${project.length ? `<h4>Project and data</h4><ul class="credit-project">${project.map(line => `<li>${escHtml(line)}</li>`).join('')}</ul>` : ''}`;
  return section;
}

/** The memory of the browser, or null where a page may not use it. */
function safeStorage() { try { return window.localStorage; } catch { return null; } }

export function createHud({
  narration,
  cases,
  shortlist = [],
  stories = [],
  methods,
  manifest,
  lightcurves = null,
  ztfOverlays = null,
  getLightcurve = null,
  ensureZtfLightcurves = null,
  curvesFailed = null,
  startGated = false,
  callbacks
}) {
  const allStars = [...cases, ...shortlist];
  const $ = id => document.getElementById(id);

  const filmSlot=star=>star?.source_id?filmRows(narration,allStars).find(row=>String(row.source_id)===String(star.source_id)):null;
  const evidence=createEvidence({
    resolveLc,
    renderModel:(...args)=>callbacks.onGalaxyObservation(...args),
    caseInfo:()=>({
      model:activeModelOverride,
      giant:currentCase?.isScaleGiants?SCALE_GIANTS_LIST.find(g=>g.id===activeGiantId):null,
      alpha:{key:activeAcMode,name:currentCase?.worlds?.find(w=>w.id===activeAcMode)?.name}
    }),
    openStars:()=>starIndex.open(),
    look:row=>callbacks.onSkyDirection?.(row),
    painted:id=>!!callbacks.missingPart?.(id)
  });
  const markers = createExplorePins($('explorePins'), {...callbacks,resolveLc,goldNames:stories.length>0,named:id=>storyNames.has(id),onReadPin:evidence.pin,starIntro:evidence.starIntro,onDetails:id=>{
    const neb=DEEP_SKY_NEBULAE.find(n=>n.id===id);
    if(neb)showNebulaCard(neb);
    else showSolarCard(id,{isOrbit:false});
  }});
  const el = {
    loader: $('loader'),
    loaderFill: $('loaderFill'),
    loaderMsg: $('loaderMsg'),
    loaderPct: $('loaderPct'),
    warpVeil: $('warpVeil'),
    earthPins: $('earthPins'),
    dataBadge: $('dataBadge'),
    modeFilm: $('modeFilm'),
    modeDeep: $('modeDeep'),
    modeFree: $('modeFree'),
    telSpeed: $('telSpeed'),
    telDistLbl: $('telDistLbl'),
    telDist: $('telDist'),
    telStars: $('telStars'),
    btnCc: $('btnCc'),
    btnSound: $('btnSound'),
    btnMethods: $('btnMethods'),
    chapterCard: $('chapterCard'),
    chapterKicker: $('chapterKicker'),
    chapterTitle: $('chapterTitle'),
    chapterLead: $('chapterLead'),
    infoStage: $('infoStage'),
    mapDock: $('mapDock'),
    mapCount: $('mapCount'),
    btnCollapseDock: $('btnCollapseDock'),
    btnStars: $('btnStars'),
    btnAllStars: $('btnAllStars'),
    starsLabel: $('starsLabel'),
    btnDockFilters: $('btnDockFilters'),
    dockMore: $('dockMore'),
    filterPills: $('filterPills'),
    mapFilterNote: $('mapFilterNote'),
    caseSearch: $('caseSearch'),
    caseList: $('caseList'),
    btnHrToggle: $('btnHrToggle'),
    btnRings: $('btnRings'),
    btnWarpToggle: $('btnWarpToggle'),
    warpLegend: $('warpLegend'),
    solarPins: $('solarPins'),
    mapListHint: $('mapListHint'),
    btnMapResults: $('btnMapResults'),
    mapFooter: $('mapFooter'),
    hrPanel: $('hrPanel'),
    hrCanvas: $('hrCanvas'),
    hrTip: $('hrTip'),
    hrCount: $('hrCount'),
    btnCloseHr: $('btnCloseHr'),
    caseDrawer: $('caseDrawer'),
    caseLcBox: $('caseLcBox'),
    caseMetaBlock: $('caseMetaBlock'),
    caseExtLinks: $('caseExtLinks'),
    btnCopyId: $('btnCopyId'),
    btnReplayCase: $('btnReplayCase'),
    btnInspectFull: $('btnInspectFull'),
    btnFlySolar: $('btnFlySolar'),
    btnVisitAlphaCen: $('btnVisitAlphaCen'),
    acFocusWrap: $('acFocusWrap'),
    acFocusRow: $('acFocusRow'),
    btnAcFirst: $('btnAcFirst'),
    btnAcSecond: $('btnAcSecond'),
    btnAcOrbit: $('btnAcOrbit'),
    caseIntro: $('caseIntro'),
    caseCrumb: $('caseCrumb'),
    giantsWrap: $('giantsWrap'),
    giantsTierRow: $('giantsTierRow'),
    giantsSelect: $('giantsSelect'),
    giantsRail: $('giantsRail'),
    giantsLegend: $('giantsLegend'),
    giantsCounter: $('giantsCounter'),
    btnGiantPrev: $('btnGiantPrev'),
    btnGiantNext: $('btnGiantNext'),
    giantsRuler: $('giantsRuler'),
    btnGiantFly: $('btnGiantFly'),
    caseRatio: $('caseRatio'),
    caseFacts: $('caseFacts'),
    caseStarFacts: $('caseStarFacts'), caseStarNote: $('caseStarNote'),
    caseFoundBlock: $('caseFoundBlock'), caseNumbers: $('caseNumbers'), caseReportBlock: $('caseReportBlock'), caseReport: $('caseReport'),
    caseClassLine: $('caseClassLine'),
    caseClassSecond: $('caseClassSecond'),
    caseActions: $('caseActions'),
    caseAboutAcc: $('caseAboutAcc'),
    caseAboutHead: $('caseAboutHead'),
    caseAbout: $('caseAbout'),
    caseViewAcc: $('caseViewAcc'),
    caseChecksAcc: $('caseChecksAcc'),
    caseChecks: $('caseChecks'),
    starFilterBar: $('starFilterBar'),
    solStarFilter: $('solStarFilter'),
    solVenusView: $('solVenusView'),
    solJupiterView: $('solJupiterView'),
    btnFreeAlphaCen: $('btnFreeAlphaCen'),
    caseTestsWrap: $('caseTestsWrap'),
    caseTechAcc: $('caseTechAcc'),
    btnToggleDrawer: $('btnToggleDrawer'),
    btnCloseCase: $('btnCloseCase'),
    btnCloseCaseLabel: $('btnCloseCaseLabel'),
    caseStatusPill: $('caseStatusPill'),
    casePubId: $('casePubId'),
    caseBadges: $('caseBadges'),
    caseId: $('caseId'),
    caseClass: $('caseClass'),
    caseName: $('caseName'),
    caseStageLabel: $('caseStageLabel'),
    caseMetric: $('caseMetric'),
    caseMetricUnit: $('caseMetricUnit'),
    btnLcZtf: $('btnLcZtf'),
    btnLcZoom: $('btnLcZoom'),
    btnPhasePlay: $('btnPhasePlay'),
    btnPhaseTrack: $('btnPhaseTrack'),
    btnRawPng: $('btnRawPng'),
    lcCanvas: $('lcCanvas'),
    lcHoverTip: $('lcHoverTip'),
    phaseSlider: $('phaseSlider'),
    lcFluxReadout: $('lcFluxReadout'),
    lcCaption: $('lcCaption'),
    caseTabs: $('caseTabs'),
    btnTabStory: $('btnTabStory'),
    btnTabData: $('btnTabData'),
    casePaneStory: $('casePaneStory'),
    casePaneData: $('casePaneData'),
    caseEvidenceStrip: $('caseEvidenceStrip'),
    caseRepeatBox: $('caseRepeatBox'),
    caseHypAcc: $('caseHypAcc'),
    caseHypBtns: $('caseHypBtns'),
    caseHypCard: $('caseHypCard'),
    caseSummaryBlock: $('caseSummaryBlock'),
    caseHypBlock: $('caseHypBlock'),
    caseDataId: $('caseDataId'),
    btnCopyIdData: $('btnCopyIdData'),
    btnDownloadJson: $('btnDownloadJson'),
    caseDataExtLinks: $('caseDataExtLinks'),
    caseCiteBox: $('caseCiteBox'),
    caseDiagGrid: $('caseDiagGrid'),
    caseDistNote: $('caseDistNote'),
    caseGateNote: $('caseGateNote'),
    caseTimeNote: $('caseTimeNote'),
    casePixelNoteBox: $('casePixelNoteBox'),
    casePixelNote: $('casePixelNote'),
    caseAiNotesBox: $('caseAiNotesBox'),
    caseAiNotes: $('caseAiNotes'),
    occulterBadge: $('occulterBadge'),
    hypOverrideBanner: $('hypOverrideBanner'),
    morphDock: $('morphDock'),
    morphDockBtns: $('morphDockBtns'),
    scaleRibbon: $('scaleRibbon'),
    skySight: $('skySight'),
    mwBeacon: $('mwBeacon'),
    shotFlash: $('shotFlash'),
    shotToast: $('shotToast'),

    btnLcHelp: $('btnLcHelp'),
    lcHelpBox: $('lcHelpBox'),
    lcLegZtf: $('lcLegZtf'),
    nebulaCard: $('nebulaCard'),
    btnNebClose: $('btnNebClose'),
    btnNebZoomImg: $('btnNebZoomImg'),
    nebImg: $('nebImg'),
    nebTitle: $('nebTitle'),
    nebMeta: $('nebMeta'),
    nebLookback: $('nebLookback'),
    nebDesc: $('nebDesc'),
    nebNote: $('nebNote'),
    nebCredit: $('nebCredit'),
    btnNebPrev: $('btnNebPrev'),
    btnNebNext: $('btnNebNext'),
    solarCard: $('solarCard'),
    btnSolClose: $('btnSolClose'),
    solBadge: $('solBadge'),
    btnSolParent: $('btnSolParent'),
    solTitle: $('solTitle'),
    solEclipse:$('solEclipse'),solShadow:$('solShadow'),solDaylight:$('solDaylight'),
    solTagline: $('solTagline'),
    solStats: $('solStats'),
    solSummary: $('solSummary'),
    solHighlight: $('solHighlight'),
    solChildrenWrap: $('solChildrenWrap'),
    solChildrenLbl: $('solChildrenLbl'),
    solChildren: $('solChildren'),
    btnSolPrev: $('btnSolPrev'),
    btnSolOrbit: $('btnSolOrbit'),
    btnSolNext: $('btnSolNext'),
    caseStats: $('caseStats'),
    caseTests: $('caseTests'),
    caseSummaryHead: $('caseSummaryHead'),
    caseHypHead: $('caseHypHead'),
    caseSummary: $('caseSummary'),
    caseHypothesis: $('caseHypothesis'),
    caseCaveat: $('caseCaveat'),
    caseModelsBlock: $('caseModelsBlock'),
    caseModels: $('caseModels'),
    caseTriage: $('caseTriage'),
    caseExtinction: $('caseExtinction'),
    btnPrevCase: $('btnPrevCase'),
    btnNextCase: $('btnNextCase'),
    caseCounter: $('caseCounter'),
    caseHint: $('caseHint'),
    subtitleWrap: $('subtitleWrap'),
    subtitleText: $('subtitleText'),
    freeBar: $('freeBar'),
    missionTray: $('missionTray'),
    freeStops: $('freeStops'),
    freeMul: $('freeMul'),
    btnFreeLabels: $('btnFreeLabels'),
    btnFreeMissions: $('btnFreeMissions'),
    btnExitFree: $('btnExitFree'),
    transport: $('transport'),
    btnPlay: $('btnPlay'),
    btnRestart: $('btnRestart'),
    clockNow: $('clockNow'),
    clockEnd: $('clockEnd'),
    railFill: $('railFill'),
    railTicks: $('railTicks'),
    seek: $('seek'),
    btnRate: $('btnRate'),
    actNav: $('actNav'),
    methodsDialog: $('methodsDialog'),
    methodsToc: $('methodsToc'),
    methodsBody: $('methodsBody'),
    methodsAuthor: $('methodsAuthor'),
    methodsDoi: $('methodsDoi'),
    btnCloseMethods: $('btnCloseMethods'),
    pngDialog: $('pngDialog'),
    pngOverlay: $('pngOverlay'),
    pngImg: $('pngImg'),
    pngNote: $('pngNote'),
    btnClosePng: $('btnClosePng')
  };
  /** What lies at the lower edge of the free flight: the row of places, or the full bar where it shows. */
  const bottomEdge = () => [el.freeBar, $('qRow')].map(node => node?.getBoundingClientRect()).find(box => box?.height) ?? { height: 0, top: 0 };

  const infographics = createInfographics(el.infoStage);
  const availableFigs = new Set(manifest?.availableFigs || []);
  let currentCase = null;
  let studySequence=null,steppingTo=null;
  let currentCaseIdx = -1;
  let activeActId = null;
  let activeCueId = null;
  let earthPinNodes = new Map();
  let earthLeaderSvg = null;
  let earthLeaderLines = new Map();
  let earthLeaderDots = new Map();
  let lastSpeed = 0;
  let activeLayerFilter = 'all';
  let listRenderLimit = 120;
  let lcZoomed = false;
  let caseRateNote = '';
  let ztfOverlayOn = false;
  let activeDrawerTab = 'story';
  let activeModelOverride = null;
  const reports = hasReports(allStars);

  let activeNebula = null;
  let lastLcPlotGeom = null;
  let lastLcPhase = 0.5;
  let lastGetFluxAt = null;
  let visibleList = [...cases];

  // Interactive observed Colour-Magnitude (HR) Diagram
  const hrDiagram = createHrDiagram({
    canvas: el.hrCanvas,
    tipEl: el.hrTip,
    countEl: el.hrCount,
    stars: allStars,
    onSelect: id => callbacks.onWarpToCase(id)
  });

  // Data badge status. No invented stars stand in while the file of the checked stars is missing. The badge then says that they are missing.
  function showDataState(missing) {
    const release = missing ? ''
      : manifest?.hasReleaseCatalog ? 'PUBLIC · ' + manifest.version : '';
    el.dataBadge.textContent = release || (missing ? 'STARS NOT LOADED' : 'PREVIEW DATA');
    el.dataBadge.classList.toggle('is-release', !!release);
  }
  showDataState(false);

  const storyRail = createStoryTransport(el, narration, t => callbacks.onSeek(t));

  // Three views share two scenes. Keep the chosen scale in sync with all navigation paths.
  let activeFreeDomain = 'cosmic';
  let activeFreeStopKey = 'galaxy';
  const domWrap = document.createElement('div');
  domWrap.className = 'free-domain';
  domWrap.setAttribute('role', 'group');
  domWrap.setAttribute('aria-label', 'Explore by scale');
  const chooseFreeStop = key => {
    callbacks.onUiSfx?.('filter');
    markers.dismiss();
    if (key === 'notes') void evidence.notes($('chooseStop'));
    else if (key === 'star_index') starIndex.open();
    else if (key.startsWith('catalogue:')) openGalaxyCatalogue(key.slice(10), $('chooseStop'));
    else if (key.startsWith('case:')) callbacks.onWarpToCase(key.slice(5));
    else callbacks.onFreeStop(key);
  };
  const domBtns = new Map();
  for (const [key, title] of [['web', 'Cosmic Web'], ['discover', 'Milky Way'], ['solar', 'Solar System']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'free-dom-btn';
    button.dataset.domain = key;
    const label = document.createElement('span');
    label.textContent = title;
    button.appendChild(label);
    button.addEventListener('click', () => chooseFreeStop(key));
    domWrap.appendChild(button);
    domBtns.set(key, button);
  }
  el.freeStops.append(domWrap);
  const MISSIONS_LIST = [
    { id: 'parker',  label: 'Parker',    title: 'Parker Solar Probe (Sun · 2018-present)' },
    { id: 'iss',     label: 'ISS',       title: 'International Space Station (LEO · 420 km)' },
    { id: 'tess',    label: 'TESS',      title: 'TESS (Transit & dip survey)' },
    { id: 'jwst',    label: 'JWST',      title: 'James Webb Space Telescope (Sun-Earth L2)' },
    { id: 'roman',   label: 'Roman',     title: 'Nancy Grace Roman Space Telescope (Sun-Earth L2)' },
    { id: 'bennu',    label: 'Bennu',     title: '101955 Bennu (OSIRIS-REx asteroid)' },
    { id: 'ceres',    label: 'Ceres',     title: '1 Ceres (Asteroid belt dwarf planet · NASA Dawn)' },
    { id: 'comet67p', label: 'Comet 67P', title: '67P/Churyumov-Gerasimenko (ESA Rosetta · dual tail)' },
    { id: 'rosetta',  label: 'Rosetta',   title: 'ESA Rosetta & Philae (Comet 67P · 2014-2016)' },
    { id: 'juno',     label: 'Juno',      title: 'Juno (Jupiter polar orbiter)' },
    { id: 'cassini', label: 'Cassini',   title: 'Cassini-Huygens (Saturn · 1997-2017)' },
    { id: 'halley',  label: 'Halley',    title: 'Comet 1P/Halley (75-79 yr retrograde · next perihelion 2061)' },
    { id: 'voyager', label: 'Voyager 1', title: 'Voyager 1 (Interstellar · >165 AU)' }
  ];
  const destinations = createDestinations(el.freeStops, MISSIONS_LIST, chooseFreeStop, ESA_CONTEXT, SOLAR_INFO);
  const webStops = new Set(['observable', 'cmb', 'web', 'virgo', 'virgo_core', 'local_group']);
  function syncDestination() {
    const key = activeFreeStopKey;
    const wide = webStops.has(key) || key.startsWith('view:') || key.startsWith('CL_');
    const scale = activeFreeDomain === 'solar' ? 'solar' : wide ? 'web' : 'discover';
    for (const [id, button] of domBtns) {
      button.classList.toggle('is-active', id === scale);
      button.setAttribute('aria-pressed', String(id === scale));
    }
    destinations.set(key, activeFreeDomain);
  }
  const MISSION_IDS = new Set(MISSIONS_LIST.map(m => m.id));
  const visitedMissions = new Set();
  const missionBtns = new Map();
  const updateMissionBtnLabel = () => {
    if (!el.btnFreeMissions) return;
    const n = visitedMissions.size;
    el.btnFreeMissions.textContent = n > 0 ? `Comets & Probes ${n}/${MISSIONS_LIST.length}` : `Comets & Probes ${MISSIONS_LIST.length}`;
  };
  const markMissionVisited = (key) => {
    if (!MISSION_IDS.has(key) || visitedMissions.has(key)) return;
    visitedMissions.add(key);
    missionBtns.get(key)?.classList.add('is-visited');
    updateMissionBtnLabel();
  };
  if (el.missionTray) {
    for (const m of MISSIONS_LIST) {
      const mb = document.createElement('button');
      mb.type = 'button';
      mb.className = 'mt-btn';
      mb.dataset.stop = m.id;
      mb.textContent = m.label;
      mb.title = m.title;
      mb.addEventListener('click', () => {
        markMissionVisited(m.id);
        setActiveFreeStop(m.id);
        callbacks.onUiSfx?.('filter');
        callbacks.onFreeStop(m.id);
      });
      el.missionTray.appendChild(mb);
      missionBtns.set(m.id, mb);
    }
  }
  let showAllMissions = false;
  const syncMissionTray = () => {
    if (el.btnFreeMissions) {
      el.btnFreeMissions.hidden = activeFreeDomain !== 'solar';
      el.btnFreeMissions.classList.toggle('is-on', showAllMissions);
      el.btnFreeMissions.setAttribute('aria-pressed', String(showAllMissions));
    }
    if (el.btnFreeAlphaCen) el.btnFreeAlphaCen.hidden = activeFreeDomain !== 'solar';
    const bSurv = $('btnFreeSurvey');
    if (bSurv) bSurv.hidden = activeFreeDomain !== 'cosmic';
    const sLeg = $('surveyLegend');
    if (sLeg && activeFreeDomain !== 'cosmic') sLeg.hidden = true;
    if (el.missionTray) el.missionTray.hidden = activeFreeDomain !== 'solar' || !showAllMissions;
    document.body.classList.toggle('has-mission-tray', !!(el.missionTray && !el.missionTray.hidden && el.freeBar && !el.freeBar.hidden));
  };
  const setFreeDomain = (dom) => {
    const next = dom === 'solar' ? 'solar' : 'cosmic';
    if (el.btnFreeMissions) {
      el.btnFreeMissions.hidden = next !== 'solar';
      el.btnFreeMissions.classList.toggle('is-on', showAllMissions);
      el.btnFreeMissions.setAttribute('aria-pressed', String(showAllMissions));
    }
    if (el.btnFreeAlphaCen) el.btnFreeAlphaCen.hidden = next !== 'solar';
    const bSurv = $('btnFreeSurvey');
    if (bSurv) bSurv.hidden = next !== 'cosmic';
    const sLeg = $('surveyLegend');
    if (sLeg) sLeg.hidden = next !== 'cosmic' || !bSurv?.classList.contains('is-on');
    if (el.missionTray) el.missionTray.hidden = next !== 'solar' || !showAllMissions;
    document.body.classList.toggle('has-mission-tray', !!(el.missionTray && !el.missionTray.hidden && el.freeBar && !el.freeBar.hidden));
    if (next !== 'solar' && !(activeSolarKey && (COSMIC_CARD_SET.has(activeSolarKey) || activeSolarKey.startsWith('GIANT_POS_')))) hideSolarCard();
    if (next === 'solar' && activeSolarKey && (COSMIC_CARD_SET.has(activeSolarKey) || activeSolarKey.startsWith('GIANT_POS_'))) hideSolarCard();
    if (next === activeFreeDomain) return;
    activeFreeDomain = next;
    syncDestination();
  };
  const setActiveFreeStop = (key) => {
    activeFreeStopKey = key;
    markMissionVisited(key);
    syncDestination();
    for (const [id, mb] of missionBtns.entries()) {
      mb.classList.toggle('is-active', id === key);
    }
  };
  syncDestination();
  syncMissionTray();

  // The list of all stars of the study, in batches
  const SEARCH_LANDMARKS = [
    { c: ALPHA_CEN_LANDMARK, tag: 'TRIPLE', col: '#ffd980', hay: 'alpha centauri proxima centauri a b c rigil kentaurus toliman triple star nearest exoplanet s1 c1 jwst 4.34 ly 4.246 ly proxima 4.246 ly' },
    { c: SUN_LANDMARK, tag: 'HOME', col: '#ffe28a', hay: 'sun sol solar system sonne sonnensystem earth erde planets monde moons ceres comet halley 67p rosetta gaia l2' },
    ...ESA_CONTEXT.filter(l => !l.nonClickable).map(l => ({
      c: l,
      tag: l.kind === 'black-hole' ? 'BH' : l.kind === 'nebula' ? 'NEBULA' : 'GALAXY',
      col: l.kind === 'black-hole' ? '#d492ee' : l.kind === 'nebula' ? '#78daf2' : '#9ad4ff',
      hay: `${l.id || ''} ${l.publicId || ''} ${l.shortId || ''} ${l.shortName || ''} ${l.source_id || ''} ${l.kind === 'black-hole' ? 'black hole schwarzes loch bh' : l.kind === 'nebula' ? 'nebula nebel' : 'galaxy galaxie'} ${l.id === 'SGR_A' ? 'sagittarius sgr a* galactic centre center milky way' : ''}`.toLowerCase()
    })),
    ...COSMIC_CARD_ORDER.filter(k => k.startsWith('CL_') && SOLAR_INFO[k]).map(k => ({
      c: { id: k, publicId: SOLAR_INFO[k].name, shortId: SOLAR_INFO[k].name, shortName: SOLAR_INFO[k].tagline, headlineMetric: SOLAR_INFO[k].stats?.[0]?.v || '', distLabel: SOLAR_INFO[k].badge || 'COSMIC WEB' },
      tag: 'COSMIC',
      col: '#f6d48a',
      hay: `${k} ${SOLAR_INFO[k].name} ${SOLAR_INFO[k].badge} ${SOLAR_INFO[k].tagline} supercluster cluster void filament cosmic web wall attractor`.toLowerCase()
    })),
    {
      c: SCALE_GIANTS_LANDMARK,
      tag: 'GIANTS',
      col: '#ffd980',
      hay: 'top 20 cosmic giants largest objects scale comparator groesste objekte universum vergleich'.toLowerCase()
    },
    ...SCALE_GIANTS_LIST.map(g => ({
      c: { id: `GIANT:${g.id}`, publicId: g.name, shortId: g.short, shortName: g.tagline, headlineMetric: g.diamLabel, distLabel: g.tierLabel },
      tag: 'SCALE',
      col: g.tier === 'bh' ? '#d492ee' : g.tier === 'star' ? '#ffb870' : '#78daf2',
      hay: `giant scale ${g.rank} ${g.id} ${g.name} ${g.short} ${g.tierLabel} ${g.tagline} ${g.diamLabel}`.toLowerCase()
    }))
  ];
  function renderCaseList(query = '', keepLimit = false) {
    if (!keepLimit) listRenderLimit = 120;
    const q = query.trim().toLowerCase().replace(/^gaia\s*dr4\s+/i, '');
    el.caseList.innerHTML = '';
    const layerObj = FILTER_BY_KEY.get(activeLayerFilter);
    const matchedLandmarks = q ? SEARCH_LANDMARKS.filter(item => item.hay.includes(q)).sort((a, b) => {
      const an = String(a.c.publicId || a.c.shortId || '').toLowerCase();
      const bn = String(b.c.publicId || b.c.shortId || '').toLowerCase();
      const as = an === q ? 0 : an.startsWith(q) ? 1 : an.includes(q) ? 2 : 3;
      const bs = bn === q ? 0 : bn.startsWith(q) ? 1 : bn.includes(q) ? 2 : 3;
      return as - bs;
    }) : [];
    const filtered = [];
    for (let i = 0; i < allStars.length; i++) {
      const c = allStars[i];
      if (!q) {
        if (layerObj && !layerObj.pred(c)) continue;
      } else {
        const hay = `${c.source_id || ''} ${c.publicId || ''} ${c.shortName || ''} ${c.stageType || ''} ${c.showcase_group || ''} ${c.colour_badge || ''} ${c.artefact_mechanism || ''} ${c.simbad_types || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      filtered.push(c);
    }
    visibleList = filtered;
    const totalShown = filtered.length + matchedLandmarks.length;
    const countTxt = totalShown.toLocaleString('en-GB');
    const label = q ? (totalShown === 1 ? 'match' : 'matches') : (totalShown === 1 ? 'star' : 'stars');
    el.mapCount.textContent = q || totalShown === allStars.length ? countTxt + ' ' + label : countTxt + ' of ' + allStars.length.toLocaleString('en-GB');
    el.mapListHint.textContent = 'Show ' + countTxt + ' ' + label;
    // A chosen kind stands on its button.
    const kind = activeLayerFilter === 'all' ? '' : FILTER_BY_KEY.get(activeLayerFilter).label;
    el.btnDockFilters.textContent = kind || 'By cause';
    el.btnDockFilters.classList.toggle('is-filtered', !!kind);
    if (!keepLimit) el.caseList.scrollTop = 0;
    const frag = document.createDocumentFragment();
    for (const item of matchedLandmarks) {
      const c = item.c;
      const btn = document.createElement('button');
      btn.className = 'case-row is-ctx-row' + (currentCase?.id === c.id ? ' is-active' : '');
      btn.dataset.id = c.id;
      btn.innerHTML = `
        <span class="case-swatch" style="background:${item.col}"></span>
        <div class="case-row-main">
          <div class="case-row-top">
            <span class="case-row-title" title="${escHtml(c.shortName || c.publicId)}">${escHtml(c.publicId || c.shortId)}</span>
            <span class="case-row-met">${escHtml(c.headlineMetric || '')}</span>
          </div>
          <div class="case-row-sub"><span class="top-tag">${item.tag}</span> ${escHtml(c.shortName || '')} · ${escHtml(c.distLabel || '')}</div>
        </div>
      `;
      btn.addEventListener('click', () => callbacks.onWarpToCase(c.id));
      btn.tabIndex = frag.childElementCount ? -1 : 0;
      frag.appendChild(btn);
    }
    const limit = Math.min(filtered.length, listRenderLimit);
    for (let i = 0; i < limit; i++) {
      const c = filtered[i];
      const btn = document.createElement('button');
      btn.className = 'case-row' + (currentCase?.id === c.id ? ' is-active' : '');
      btn.dataset.id = c.id;
      const swatchCol = (c.is_artefact || c.showcase_group === 'artefact_lesson') ? '#e06a6a'
        : (c.is_known_633 || c.showcase_group === 'known_ref') ? '#5ee6b8'
        : c.event_sign === 'brightening' ? '#7cc8ff'
        : c.showcase_group === 'unconfirmed_corner' ? '#f2ad6b'
        : c.isShowcase ? '#ffe28a'
        : c.in_417_clean ? '#e8c47a'
        : '#b8c4da';
      const idLbl = c.shortId || c.id;
      const action = isActiveNucleus(c) ? 'Visit source' : 'Fly to star';
      btn.setAttribute('aria-label', [c.shortName || idLbl, action, idLbl, c.headlineMetric,
        c.distShort || c.distLabel].filter(Boolean).join(' · '));
      const tags = [];
      if (c.isShowcase) tags.push('<span class="top-tag">★</span>');
      if (c.ztf_eb_badge) tags.push('<span class="top-tag">ZTF EB</span>');
      else if (c.hasZtfOverlay) tags.push('<span class="top-tag">ZTF</span>');
      if (c.pixel_verdict === 'CLEAN') tags.push('<span class="top-tag">CLEAN</span>');
      btn.innerHTML = `
        <span class="case-swatch" style="background:${swatchCol}"></span>
        <div class="case-row-main">
          <div class="case-row-top">
            <span class="case-row-title">${escHtml(c.shortName)}</span>
            <span class="case-row-met">${escHtml(c.headlineMetric)}</span>
          </div>
          <div class="case-row-sub">${escHtml(idLbl)}${tags.join('')} · ${escHtml(c.distShort || c.distLabel)}</div>
          <div class="map-action" aria-hidden="true">${action} ›</div>
        </div>
      `;
      btn.addEventListener('click', () => callbacks.onWarpToCase(c.id));
      btn.tabIndex = frag.childElementCount ? -1 : 0;
      frag.appendChild(btn);
    }
    if (filtered.length > limit) {
      const more = document.createElement('button');
      more.type = 'button';
      more.tabIndex = -1;
      more.className = 'case-load-more';
      more.textContent = `Show all ${countTxt} stars (+${(filtered.length - limit).toLocaleString('en-US')})`;
      more.addEventListener('click', () => {
        const next = el.caseList.childElementCount - 1;
        listRenderLimit = filtered.length;
        renderCaseList(el.caseSearch.value, true);
        el.caseList.children[next]?.focus();
      });
      frag.appendChild(more);
    }
    if (!totalShown) {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.tabIndex = 0;
      reset.className = 'case-load-more';
      reset.textContent = q ? 'No matches. Clear search' : 'No stars in this group. Show all';
      reset.addEventListener('click', () => {
        if (q) {
          el.caseSearch.value = '';
          renderCaseList();
          el.caseSearch.focus();
        } else {
          el.filterPills.querySelector('[data-filter="all"]').click();
          el.caseList.querySelector('button')?.focus();
        }
      });
      frag.appendChild(reset);
    }
    el.caseList.appendChild(frag);
  }
  /** The chosen kind also stands on the button that opens the list, with the way back to all stars beside it. */
  function markMapFilters() {
    const chosen = FILTER_BY_KEY.get(activeLayerFilter), all = activeLayerFilter === 'all';
    el.starsLabel.textContent = all ? 'Stars' : chosen.label + ' ' + allStars.filter(chosen.pred).length.toLocaleString('en-GB');
    el.btnAllStars.hidden = all;
    el.mapFilterNote.textContent = chosen.note;
    for (const pill of el.mapDock.querySelectorAll('[data-filter]')) {
      const active = pill.dataset.filter === activeLayerFilter;
      pill.classList.toggle('is-active', active);
      pill.setAttribute('aria-pressed', String(active));
    }
  }
  // One pill for each kind that the loaded stars have, with its number.
  el.filterPills.replaceChildren(...MAP_FILTERS.map(({ key, label, note, pred }) => [key, label, note, allStars.filter(pred).length]).filter(([, , , n]) => n).map(([key, label, note, n]) => {
    const pill = document.createElement('button'), number = document.createElement('b');
    pill.type = 'button'; pill.className = 'f-pill'; pill.dataset.filter = key; pill.title = note;
    number.textContent = n.toLocaleString('en-GB');
    pill.append(label + ' ', number);
    return pill;
  }));
  markMapFilters();
  renderCaseList();

  // Split long factual paragraphs on sentence boundaries into readable ~420-char chunks (never drops characters)
  function splitReadableParagraphs(text) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const blocks = raw.split(/\n{2,}/);
    const out = [];
    for (const blk of blocks) {
      if (blk.length <= 460) { out.push(blk); continue; }
      const sents = blk.split(/(?<=[.!?])\s+(?=[A-Z])/g);
      let cur = '';
      for (const s of sents) {
        if (cur && cur.length + s.length + 1 > 430) { out.push(cur.trim()); cur = s; }
        else cur = cur ? `${cur} ${s}` : s;
      }
      if (cur.trim()) out.push(cur.trim());
    }
    return out.length ? out : [raw];
  }

  // Populate Methods & Caveats dialog (In-short summary + sticky TOC + compact SVG charts + readable prose)
  function buildMethodsDialog() {
    el.methodsBody.innerHTML = '';
    const tocItems = [];
    const addToc = (id, label) => tocItems.push({ id, label });

    const shortBox = document.createElement('section');
    shortBox.id = 'm-short';
    shortBox.className = 'm-short';
    shortBox.innerHTML = `
      <div class="m-short-kicker">In short</div>
      <ul>
        <li><b>The stars</b> Programs searched the light of 67.5 million stars for sudden changes. 2,649 stars were then examined one by one, each by an AI model with measurements of several telescopes. 1,806 of them are shown here. Left out are those with a finding that a star list or another team already has. All are candidates. No astronomer has checked them yet.</li>
        <li><b>What a star page says</b> First what happened, then the most likely cause, then the strongest doubt. The Data tab has the numbers and the words of the report.</li>
        <li><b>What you see up close</b> The light curve is measured. The picture of the star is an illustration of the most likely cause. No telescope has seen it.</li>
        <li><b>Reading the map</b> Each star stands in the direction where Gaia measured it. Where the distance is uncertain, the page says so.</li>
      </ul>
      <details class="m-sample">
        <summary>All data and programs</summary>
        <p>The measurements, the full report of each star, the table and all programs are open to everyone in release 2.1 of the study catalogue, <a href="${escHtml(SITE.doiUrl)}" target="_blank" rel="noopener">DOI ${escHtml(SITE.doi)}</a>. <a href="${escHtml(SITE.conceptDoiUrl)}" target="_blank" rel="noopener">This link</a> always leads to the newest version. The <a href="${escHtml(SITE.pipelineRepo)}" target="_blank" rel="noopener">programs and texts</a> are also on GitHub.</p>
      </details>
    `;
    el.methodsBody.appendChild(shortBox);
    addToc('m-short', 'In short');

    const chartsWrap = document.createElement('section');
    chartsWrap.id = 'm-charts';
    chartsWrap.innerHTML = buildMethodsChartsHtml();
    el.methodsBody.appendChild(chartsWrap);
    addToc('m-charts', 'Charts');

    const shortLabels = ['The search', 'One AI per star', 'Checks', 'Levels', 'Found before', 'Limits', 'Drawn or measured', 'Personal note', 'Sources & licence'];
    const openingNote = {
      heading: 'Opening sky',
      body: "The opening shows the stars in this study, projected from their Galactic coordinates. Gaia surveyed the sky for more than a decade. The fourth release covers 66 months, from July 2014 to January 2020.\n\nSome of them get brighter and more of them fade. Each one changes as much as Gaia measured at its strongest change. These changes happened on different dates. The stars that stay still are there for context. They may also vary.\n\nThe timing, apparent sizes, colours and contrast are illustrative. Open Stars to see the individual visits, their uncertainties and the gaps between them. The original opening music was generated with Eleven Music. It does not represent a recording from space."
    };
    [...(methods.sections || []), openingNote].forEach((sec, idx) => {
      const id = `m-sec-${idx}`;
      const div = document.createElement('section');
      div.id = id;
      div.className = 'm-sec';
      const h = document.createElement('h3');
      h.textContent = sec.heading;
      div.appendChild(h);
      for (const para of splitReadableParagraphs(sec.body)) {
        const p = document.createElement('p');
        p.textContent = para;
        div.appendChild(p);
      }
      el.methodsBody.appendChild(div);
      addToc(id, shortLabels[idx] || sec.heading.split(/[&,]/)[0].trim());
    });

    const projSec = document.createElement('section');
    projSec.id = 'm-projects';
    projSec.className = 'm-projects';
    projSec.innerHTML = `
      <div class="m-short-kicker">Open Source · By Fabian Juenemann</div>
      <h3>Salt Engine &amp; More Projects</h3>
      <p class="proj-intro">Built independently with one guiding idea: AI should leave people more capable, not more dependent. If something in this documentary sparked your curiosity, here is where to explore next.</p>
      <a class="proj-card is-hero" href="https://github.com/fabian-juenemann/salt-engine" target="_blank" rel="noopener">
        <div class="proj-top">
          <span class="proj-name">Salt Engine <small>(saltkit-webgl v2.3.0)</small></span>
          <span class="proj-tag is-gold">Powers this 3D demo</span>
        </div>
        <p class="proj-desc">Salt draws the stars, gas and dust in this film. Its WebGL2 renderer uses Three.js r187. On a still view, the engine can reuse the last view of the galaxy while the controls stay responsive.</p>
        <p class="proj-why">Open the source for the rendering tools, examples and browser checks.</p>
        <div class="proj-meta">JavaScript · Apache-2.0 · github.com/fabian-juenemann/salt-engine &#8599;</div>
      </a>
      <div class="proj-grid">
        <a class="proj-card" href="https://github.com/fabian-juenemann/gaia-dr4-dip-candidates" target="_blank" rel="noopener">
          <div class="proj-top">
            <span class="proj-name">gaia-dr4-dip-candidates</span>
            <span class="proj-tag">Catalogue &amp; programs</span>
          </div>
          <p class="proj-desc">The catalogue behind this app: the search for sudden changes, the task for the AI models word for word, and the programs that checked the results.</p>
          <p class="proj-why"><b>Great for you if:</b> you want to inspect the raw numbers, audit the methods, or run your own checks on Gaia DR4.</p>
          <div class="proj-meta">Python · Apache-2.0 / CC BY-NC 4.0 &#8599;</div>
        </a>
        <a class="proj-card" href="https://github.com/fabian-juenemann/when-stars-grow-dark" target="_blank" rel="noopener">
          <div class="proj-top">
            <span class="proj-name">when-stars-grow-dark</span>
            <span class="proj-tag">This documentary</span>
          </div>
          <p class="proj-desc">Full source code for this standalone 3D documentary: procedural star shaders, warped Milky Way, geodesic black-hole lensing, guided narration, and interactive light-curve viewer.</p>
          <p class="proj-why"><b>Great for you if:</b> you want to see how Salt Engine, custom GLSL shaders, and science storytelling fit into one static bundle.</p>
          <div class="proj-meta">JavaScript · Apache-2.0 / CC BY-NC 4.0 &#8599;</div>
        </a>
        <a class="proj-card" href="https://github.com/fabian-juenemann/scaled-thinking-plugin" target="_blank" rel="noopener">
          <div class="proj-top">
            <span class="proj-name">scaled-thinking-plugin</span>
            <span class="proj-tag">Everyday AI · EN/DE</span>
          </div>
          <p class="proj-desc">Free, local-first AI toolkit (6 bilingual skills, 16 packs, zero tracking) that asks for your take first, checks sources and numbers, and leaves you with reusable methods.</p>
          <p class="proj-why"><b>Great for you if:</b> you want AI in daily work to sharpen your own skills instead of making you more dependent.</p>
          <div class="proj-meta">JavaScript · Apache-2.0 &amp; CC BY 4.0 &#8599;</div>
        </a>
        <a class="proj-card" href="https://github.com/fabian-juenemann/open-research-loops" target="_blank" rel="noopener">
          <div class="proj-top">
            <span class="proj-name">open-research-loops</span>
            <span class="proj-tag">Open science</span>
          </div>
          <p class="proj-desc">Parallel, vendor-agnostic research loops for open-science questions - autonomous or coached - producing evidence-tagged reports that keep negative results on record.</p>
          <p class="proj-why"><b>Great for you if:</b> you are a researcher, student, or curious builder who wants to test ideas fast and honestly with a coding agent.</p>
          <div class="proj-meta">Python · Apache-2.0 &amp; CC BY 4.0 &#8599;</div>
        </a>
        <a class="proj-card is-span" href="https://github.com/fabian-juenemann/present-together" target="_blank" rel="noopener">
          <div class="proj-top">
            <span class="proj-name">present-together</span>
            <span class="proj-tag">Talks &amp; teaching</span>
          </div>
          <p class="proj-desc">A competence-enhancing guide and agent skill for co-designing interactive presentations and lectures with AI, from core message to tested live audience activities.</p>
          <p class="proj-why"><b>Great for you if:</b> you give talks or teach and want your audience engaged instead of staring at passive slides.</p>
          <div class="proj-meta">JavaScript · Apache-2.0 &amp; CC BY 4.0 &#8599;</div>
        </a>
      </div>
      <p class="proj-foot">All repositories &amp; profile: <a href="https://github.com/fabian-juenemann" target="_blank" rel="noopener">github.com/fabian-juenemann &#8599;</a> · Study catalogue 2.1: <a href="${escHtml(SITE.doiUrl)}" target="_blank" rel="noopener">${escHtml(SITE.doi)} &#8599;</a></p>
    `;
    el.methodsBody.appendChild(projSec);
    addToc('m-projects', 'Projects');

    el.methodsBody.appendChild(buildCredits(methods.credits));
    addToc('m-credits', 'Credits');

    const scrollMethodsTo = (id, smooth = true) => {
      const body = el.methodsBody;
      const target = body?.querySelector(`#${id}`);
      if (!body || !target) return;
      const top = Math.max(0, body.scrollTop + target.getBoundingClientRect().top - body.getBoundingClientRect().top - 14);
      const motion = smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      body.scrollTo({ top, behavior: motion ? 'smooth' : 'instant' });
      target.tabIndex = -1;
      target.focus({preventScroll: true});
    };

    if (el.methodsToc) {
      el.methodsToc.innerHTML = '';
      const jump = document.createElement('select');
      jump.className = 'toc-jump';
      jump.setAttribute('aria-label', 'Jump to a section');
      jump.setAttribute('aria-controls', 'methodsBody');
      jump.add(new Option('Jump to a section', ''));
      jump.addEventListener('change', () => {
        if (jump.value) scrollMethodsTo(jump.value, false);
        jump.value = '';
      });
      el.methodsToc.appendChild(jump);
      for (const item of tocItems) {
        jump.add(new Option(item.label, item.id));
        const b = document.createElement('button');
        b.className = 'toc-pill';
        b.textContent = item.label;
        b.addEventListener('click', () => scrollMethodsTo(item.id, true));
        el.methodsToc.appendChild(b);
      }
    }

    el.methodsAuthor.textContent = `${SITE.author} · ${SITE.authorYear}`;
    el.methodsDoi.textContent = `${SITE.licence} · DOI ${SITE.doi}`;
  }
  buildMethodsDialog();

  // Light-curve Retina Canvas renderer (supports both schematic verified-metric preview & real epoch arrays)
  const lcCtx = el.lcCanvas.getContext('2d');
  let lcScrubbing = false;

  // Resolve real lightcurve (full normalized Gaia DR4 curve of every star of the study)
  const markedCache = new Map();
  function resolveLc(caseObj) {
    if (!caseObj || caseObj.isContext) return null;
    const sid = String(caseObj.source_id || caseObj.id);
    if (lightcurves && lightcurves[sid]) return lightcurves[sid];
    const hydrated = getLightcurve?.(sid);
    if (hydrated) return hydrated;
    if (Array.isArray(caseObj.markedLc) && caseObj.markedLc.length) {
      if (!markedCache.has(caseObj.id)) {
        const t_day = [], flux_g = [], flux_bp = [], flux_rp = [], flux_g_err = [], marked = [];
        for (const r of caseObj.markedLc) {
          t_day.push(r[0]); flux_g.push(r[1]); flux_bp.push(r[2]); flux_rp.push(r[3]); flux_g_err.push(r[4]); marked.push(1);
        }
        markedCache.set(caseObj.id, { t_day, flux_g, flux_bp, flux_rp, flux_g_err, marked, markedOnly: true });
      }
      return markedCache.get(caseObj.id);
    }
    return null;
  }

  // Story only. The days are actual Gaia G visits in the published showcase.
  // Stop times are fractions of the narration before each model appears.
  const oddityViews = {
    '2198108637988867072': {
      label: 'One Gaia dip. Ground observations reveal repeats.',
      model: 'Eclipsing stars',
      marks: [1929.377, 1929.553],
      stops: [[0,1858.573],[.16,1885.894],[.24,1929.377],[.37,1929.377],
        [.45,1929.553],[.57,1929.553],[.82,2051.017],[1,2108.219]]
    },
    '2036041311249996160': {
      label: 'Two dips, with gaps in the observations.',
      model: 'Ringed companion',
      marks: [2625.825, 3103.053],
      stops: [[0,2459.487],[.18,2563.950],[.27,2625.825],[.34,2625.825],
        [.41,2682.061],[.55,3002.374],[.65,3103.053],[.74,3103.053],
        [.88,3157.993],[1,3175.494]]
    },
    '5300890113229345280': {
      label: 'A slow fade and recovery, sampled at intervals.',
      model: 'Gas disc around the star',
      marks: [2745.133],
      stops: [[0,2488.128],[.23,2550.657],[.45,2745.133],[.56,2745.133],
        [.9,3094.437],[1,3122.604]]
    }
  };

  function makeOddity(star, real) {
    const view = star.plain_en ? null : oddityViews[star.source_id];
    if (!view || !real?.t_day || real.markedOnly) return null;
    const {stops, marks} = view;
    const start = stops[0][1], end = stops[stops.length - 1][1];
    // Fail back to the ordinary view if this version of the curve is unavailable.
    if (!stops.every(([,day]) => Number.isFinite(real.flux_g?.[real.t_day.indexOf(day)]))) return null;
    const indices = marks.map(day => real.t_day.indexOf(day));
    return {
      ...view, real, start, end, indices, window: [start, end], index: real.t_day.indexOf(start),
      // Only the illustrated shadow moves continuously. The gold cursor and
      // brightness always refer to the same original, discrete observation.
      advance(progress) {
        let i = 1;
        while (i < stops.length - 1 && progress > stops[i][0]) i++;
        const [u0, t0] = stops[i - 1], [u1, t1] = stops[i];
        const day = t0 + (t1 - t0) * Math.max(0, Math.min(1, (progress - u0) / (u1 - u0)));
        this.index = closestVisit(real, day, start, end);
        return day;
      }
    };
  }

  let oddity = null;
  const filmDots = document.createElement('canvas');
  filmDots.id = 'filmDots';
  filmDots.width = 216;
  filmDots.height = 56;
  filmDots.setAttribute('role','img');
  el.caseMetric.parentElement.append(filmDots);
  const lcTitle = el.caseDrawer.querySelector('.lc-title');
  const normalTitle = lcTitle.textContent;
  const normalChartLabel = el.lcCanvas.getAttribute('aria-label');
  function setOddity(view) {
    if (!view && !oddity) return;
    oddity = view;
    el.caseDrawer.classList.toggle('is-oddity', !!view);
    lcTitle.textContent = view ? 'Gaia G · Gaps have no readings' : normalTitle;
    const label = view ? view.label + ' Each dot is a Gaia brightness measurement.' : normalChartLabel;
    el.lcCanvas.setAttribute('aria-label', label);
    if (view) filmDots.setAttribute('aria-label', label);
  }

  // Compact film caption. No lines between visits, no model flux, no new
  // requests. Repaint only when a different visit is highlighted.
  function drawFilmDots(view, model) {
    const selected = model ? -1 : view.index;
    if (selected === view.drawn) return;
    const ctx = filmDots.getContext('2d');
    if (!ctx) return;
    const {real, start, end, indices} = view;
    const t = real.t_day, g = real.flux_g;
    const first = t.indexOf(start), last = t.indexOf(end);
    let lo = 1, hi = 1;
    for (let i = first; i <= last; i++) {
      if (!Number.isFinite(g[i])) continue;
      lo = Math.min(lo, g[i]);
      hi = Math.max(hi, g[i]);
    }
    const w = filmDots.width, h = filmDots.height;
    const x = i => 7 + (t[i] - start) / (end - start) * (w - 14);
    const y = i => 7 + (hi - g[i]) / Math.max(0.001, hi - lo) * (h - 14);
    ctx.clearRect(0, 0, w, h);
    for (let i = first; i <= last; i++) {
      if (!Number.isFinite(g[i])) continue;
      const focus = indices.includes(i);
      ctx.beginPath();
      ctx.arc(x(i), y(i), focus ? 3.8 : 2.7, 0, Math.PI * 2);
      ctx.fillStyle = focus ? '#ffda91' : '#dfeeff';
      ctx.fill();
    }
    if (selected >= 0) {
      ctx.beginPath();
      ctx.arc(x(selected), y(selected), 6, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffdc9b';
      ctx.stroke();
    }
    view.drawn = selected;
  }

  function getLcWindow(caseObj, real) {
    if (lcZoomed && oddity && real === oddity.real) return oddity.window;
    if (!real?.t_day?.length) return [1660, 3675];
    const tAll0 = Math.min(...real.t_day);
    const tAll1 = Math.max(...real.t_day);
    if (!lcZoomed) return [Math.min(1660, tAll0), Math.max(3675, tAll1)];
    // Smart zoom onto the marked/event window
    const tf = Number.isFinite(caseObj.t_first_marked) ? caseObj.t_first_marked : null;
    const tl = Number.isFinite(caseObj.t_last_marked) ? caseObj.t_last_marked : null;
    const center = Number.isFinite(caseObj.eventCenterDay) ? caseObj.eventCenterDay : (tf != null && tl != null ? (tf + tl) * 0.5 : (tAll0 + tAll1) * 0.5);
    const span = Number.isFinite(caseObj.eventSpanDays) ? Math.max(6, caseObj.eventSpanDays) : (tf != null && tl != null ? Math.max(60, (tl - tf) * 1.8) : 300);
    let half = Math.max(16, span * 0.65);
    // For very brief events (e.g. a single 106.5-min scan pair), widen slightly so at least one neighbouring baseline visit shows on the chart.
    if (span < 35 && Array.isArray(real.t_day) && real.t_day.length > 2) {
      let nearestBase = Infinity;
      for (let i = 0; i < real.t_day.length; i++) {
        if (real.marked && real.marked[i]) continue;
        const dt = Math.abs(real.t_day[i] - center);
        if (dt > 1.0 && dt < nearestBase) nearestBase = dt;
      }
      if (Number.isFinite(nearestBase)) {
        half = Math.min(85, Math.max(half, nearestBase * 1.15));
      }
    }
    return [Math.max(tAll0 - 15, center - half), Math.min(tAll1 + 15, center + half)];
  }

  const curveTools=createCurveTools({
    $, callbacks, full:()=>{if(lcZoomed)setLcZoom(false)},
    choose:id=>{
      const button=Array.from(el.caseHypBtns?.querySelectorAll('button[data-model]')||[])
        .find(node=>node.dataset.model===id);
      if(button)button.click();
    },
    getWindow:()=>getLcWindow(currentCase,resolveLc(currentCase)),
    getPhase:()=>lastLcPhase
  });
  const judge=createJudge({
    manifest,drawer:el.caseDrawer,place:$('caseEvidence').querySelector('.study-actions'),
    curveOf:id=>resolveLc({source_id:id}),
    groundOf:async(telescope,id)=>telescope==='ztf'?(await ensureZtfLightcurves?.())?.[id]??null:null,
    still:()=>!!callbacks.isMotionReduced?.(),hush:()=>{curveTools.stop();callbacks.onHushCase?.()},bare:on=>callbacks.onBareCase?.(on),
    closed:()=>{if(currentCase)drawLightCurve(currentCase,lastLcPhase,lastGetFluxAt)}
  });
  function drawLightCurve(caseObj, phase, getFluxAt) {
    if (!caseObj || !lcCtx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = el.lcCanvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) {
      if (oddity) drawFilmDots(oddity, activeModelOverride);
      return;
    }
    const W = Math.max(240, Math.round(rect.width || 340));
    const H = Math.max(104, Math.round(rect.height || 138));
    if (el.lcCanvas.width !== Math.round(W * dpr) || el.lcCanvas.height !== Math.round(H * dpr)) {
      el.lcCanvas.width = Math.round(W * dpr);
      el.lcCanvas.height = Math.round(H * dpr);
    }
    lcCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lcCtx.clearRect(0, 0, W, H);

    const padL = 36, padR = 10, padT = 12, padB = 20;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const real = resolveLc(caseObj);
    const hasReal = !!(real && Array.isArray(real.t_day) && real.t_day.length > 0);
    const sid = String(caseObj.source_id || caseObj.id);
    const ztf = (ztfOverlayOn && ztfOverlays) ? ztfOverlays[sid] : null;
    lastLcPhase = phase;
    lastGetFluxAt = getFluxAt || lastGetFluxAt;

    let yMin = 0.8, yMax = 1.08, t0 = 1666, t1 = 3672, tGaia0 = 1666, tGaia1 = 3672;
    if (hasReal) {
      [t0, t1] = getLcWindow(caseObj, real);
      tGaia0 = t0; tGaia1 = t1;
      if (ztf && ztf.points?.length && !lcZoomed) {
        let zMax = t1;
        for (let i = 0; i < ztf.points.length; i++) if (ztf.points[i].t > zMax) zMax = ztf.points[i].t;
        t1 = Math.max(t1, zMax + 40);
      }
      // Compute robust Y-axis primarily from G (so a single noisy BP/RP outlier never squashes the curve)
      let loG = 1.0, hiG = 1.0;
      for (let i = 0; i < real.t_day.length; i++) {
        const t = real.t_day[i], g = real.flux_g?.[i];
        if (t < t0 || t > t1 || !Number.isFinite(g)) continue;
        if (g < loG) loG = g;
        if (g > hiG) hiG = g;
      }
      const spanG = Math.max(0.04, hiG - loG);
      let lo = loG, hi = hiG;
      const scanColor = arr => {
        if (!arr) return;
        for (let i = 0; i < arr.length; i++) {
          const t = real.t_day[i], v = arr[i];
          if (t < t0 || t > t1 || !Number.isFinite(v)) continue;
          if (v < loG - spanG * 0.65 || v > hiG + spanG * 0.65) continue; // ignore extreme single-band spikes
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      };
      if (!oddity) { scanColor(real.flux_bp); scanColor(real.flux_rp); }
      // On explicit ground follow-up, include every visible square in the
      // vertical scale as well as extending the calendar to the later dates.
      if (oddity && ztf?.points) {
        for (const point of ztf.points) {
          if (point.t < t0 || point.t > t1 || !Number.isFinite(point.flux)) continue;
          lo = Math.min(lo, point.flux);
          hi = Math.max(hi, point.flux);
        }
      }
      const padY = Math.max(oddity ? 0.004 : 0.025, (hi - lo) * 0.14);
      yMin = Math.max(0, lo - padY);
      yMax = hi + padY;
    } else {
      const isBright = caseObj.event_sign === 'brightening';
      const maxDip = Math.max(Math.abs(caseObj.g_depth || 0), Math.abs(caseObj.bp_depth || 0), Math.abs(caseObj.rp_depth || 0), 0.04);
      yMin = isBright ? 0.7 : Math.max(0.0, 1.0 - maxDip * 1.28);
      yMax = isBright ? Math.max(1.5, (caseObj.peakFactor || 1.4) * 1.15) : 1.0 + Math.max(0.03, maxDip * 0.18);
    }
    const yOf = v => padT + (1 - (v - yMin) / Math.max(0.001, yMax - yMin)) * ph;
    const xOf = u => padL + u * pw;

    // Subtle horizontal grid + baseline 1.00
    lcCtx.font = '9.5px "JetBrains Mono", ui-monospace, monospace';
    lcCtx.textAlign = 'right';
    lcCtx.textBaseline = 'middle';
    const ticks = [yMin + (yMax - yMin) * 0.12, 1.0, yMax - (yMax - yMin) * 0.12]
      .filter((v, idx, arr) => idx === 1 || Math.abs(v - 1.0) > (yMax - yMin) * 0.18);
    for (const tv of ticks) {
      const y = yOf(tv);
      const isBase = Math.abs(tv - 1) < 0.001;
      lcCtx.strokeStyle = isBase ? 'rgba(242,240,234,0.32)' : 'rgba(242,240,234,0.08)';
      lcCtx.lineWidth = isBase ? 1 : 0.75;
      lcCtx.setLineDash(isBase ? [3, 3] : []);
      lcCtx.beginPath(); lcCtx.moveTo(padL, y); lcCtx.lineTo(W - padR, y); lcCtx.stroke();
      lcCtx.setLineDash([]);
      lcCtx.fillStyle = isBase ? 'rgba(242,240,234,0.68)' : 'rgba(242,240,234,0.44)';
      lcCtx.fillText(tv.toFixed(tv >= 2 ? 1 : 2), padL - 5, y);
    }

    if (hasReal) {
      const span = Math.max(0.05, t1 - t0);
      // Faint G trendline connecting sorted visible epochs (only for full epoch arrays, not sparse marked-only transits)
      if (!real.markedOnly && !oddity) {
        lcCtx.strokeStyle = 'rgba(242,240,234,0.14)';
        lcCtx.lineWidth = 0.9;
        lcCtx.beginPath();
        let started = false;
        for (let i = 0; i < real.t_day.length; i++) {
          const t = real.t_day[i], g = real.flux_g?.[i];
          if (t < t0 || t > t1 || !Number.isFinite(g)) continue;
          const x = xOf((t - t0) / span), y = yOf(g);
          if (!started) { lcCtx.moveTo(x, y); started = true; } else lcCtx.lineTo(x, y);
        }
        lcCtx.stroke();
      }

      // Clip to plot area
      lcCtx.save();
      lcCtx.beginPath(); lcCtx.rect(padL - 2, padT - 2, pw + 4, ph + 4); lcCtx.clip();

      // Subtle shaded +-g_err_med baseline band for compact walkable-only curves (no per-point error array)
      if (!real.flux_g_err && Number.isFinite(real.g_err_med) && real.g_err_med > 0) {
        const yHi = yOf(1.0 + real.g_err_med);
        const yLo = yOf(1.0 - real.g_err_med);
        lcCtx.fillStyle = 'rgba(242,240,234,0.09)';
        lcCtx.fillRect(padL, yHi, pw, Math.max(1.5, yLo - yHi));
      }

      // Optional ground-based ZTF DR24 overlay (g=#48d69a, r=#f07c64, i=#e8c47a; flux = 10^(-0.4*dmag)).
      // Drawn as hollow squares so ground follow-up never reads as Gaia space photometry (filled marks),
      // and ZTF r stays distinct from Gaia RP without relying on hue alone (colour-vision-deficiency safe).
      if (ztf && ztf.points?.length) {
        const zCol = { g: 'rgba(72,214,154,0.55)', r: 'rgba(240,124,100,0.52)', i: 'rgba(232,196,122,0.48)' };
        lcCtx.lineWidth = 0.8;
        for (let i = 0; i < ztf.points.length; i++) {
          const zp = ztf.points[i];
          if (zp.t < t0 || zp.t > t1 || !Number.isFinite(zp.flux)) continue;
          lcCtx.strokeStyle = zCol[zp.band] || 'rgba(72,214,154,0.6)';
          lcCtx.strokeRect(xOf((zp.t - t0) / span) - 1.4, yOf(zp.flux) - 1.4, 2.8, 2.8);
        }
      }

      // Marker shape encodes the band as well as colour: G = large disc, BP = small disc, RP = diamond
      const plotDots = (arr, color, r, shape = 'disc') => {
        if (!arr) return;
        lcCtx.fillStyle = color;
        for (let i = 0; i < arr.length; i++) {
          const t = real.t_day[i], v = arr[i];
          if (t < t0 || t > t1 || !Number.isFinite(v)) continue;
          const x = xOf((t - t0) / span), y = yOf(v);
          lcCtx.beginPath();
          if (shape === 'diamond') {
            const d = r * 1.3;
            lcCtx.moveTo(x, y - d); lcCtx.lineTo(x + d, y); lcCtx.lineTo(x, y + d); lcCtx.lineTo(x - d, y); lcCtx.closePath();
          } else {
            lcCtx.arc(x, y, r, 0, Math.PI * 2);
          }
          lcCtx.fill();
        }
      };
      if (!oddity) plotDots(real.flux_rp, 'rgba(217,123,115,0.80)', 1.9, 'diamond');
      if (!oddity) plotDots(real.flux_bp, 'rgba(142,200,246,0.84)', 1.9);

      // Subtle vertical error bars for G
      if (real.flux_g_err) {
        lcCtx.strokeStyle = 'rgba(242,240,234,0.32)';
        lcCtx.lineWidth = 0.8;
        for (let i = 0; i < real.t_day.length; i++) {
          const t = real.t_day[i], g = real.flux_g?.[i], e = real.flux_g_err[i];
          if (t < t0 || t > t1 || !Number.isFinite(g) || !Number.isFinite(e) || e <= 0) continue;
          const x = xOf((t - t0) / span);
          lcCtx.beginPath(); lcCtx.moveTo(x, yOf(g - e)); lcCtx.lineTo(x, yOf(g + e)); lcCtx.stroke();
        }
      }
      plotDots(real.flux_g, 'rgba(242,240,234,0.95)', 2.4);

      // Gold Story rings identify the narrated visits, independently of
      // the detector flags shown in coral in the full interactive study.
      if (oddity) {
        lcCtx.strokeStyle = '#ffda91';
        lcCtx.lineWidth = 1.4;
        for (const i of oddity.indices) {
          const t = real.t_day[i];
          if (t < t0 || t > t1) continue;
          lcCtx.beginPath(); lcCtx.arc(xOf((t - t0) / span), yOf(real.flux_g[i]), 5.2, 0, Math.PI * 2); lcCtx.stroke();
        }
      } else if (real.marked) {
        lcCtx.strokeStyle = '#e88b5a';
        lcCtx.lineWidth = 1.25;
        for (let i = 0; i < real.t_day.length; i++) {
          const t = real.t_day[i], g = real.flux_g?.[i];
          if (!real.marked[i] || t < t0 || t > t1 || !Number.isFinite(g)) continue;
          lcCtx.beginPath(); lcCtx.arc(xOf((t - t0) / span), yOf(g), 5.0, 0, Math.PI * 2); lcCtx.stroke();
        }
      }
      lcCtx.restore();

      // In-canvas ZTF key (top padding strip) so the ground-based overlay is never unlabeled
      if (ztf && ztf.points?.length) {
        lcCtx.save();
        lcCtx.font = '9px "JetBrains Mono", ui-monospace, monospace';
        lcCtx.textBaseline = 'middle';
        lcCtx.textAlign = 'right';
        const ky = 6;
        let kx = W - padR;
        const bands = [['i', 'rgba(232,196,122,0.9)'], ['r', 'rgba(240,124,100,0.95)'], ['g', 'rgba(72,214,154,0.95)']];
        for (const [bn, bc] of bands) {
          lcCtx.fillStyle = 'rgba(242,240,234,0.72)';
          lcCtx.fillText(bn, kx, ky);
          kx -= lcCtx.measureText(bn).width + 3;
          lcCtx.strokeStyle = bc; lcCtx.lineWidth = 1;
          lcCtx.strokeRect(kx - 3.5, ky - 1.75, 3.5, 3.5);
          kx -= 9;
        }
        lcCtx.fillStyle = 'rgba(242,240,234,0.62)';
        lcCtx.fillText('ZTF ground', kx, ky);
        lcCtx.restore();
      }

      // Active cursor & nearest real epoch readout (strictly anchored to Gaia window even when ZTF stretches t1 to 2025!)
      const gaiaSpan = Math.max(0.05, tGaia1 - tGaia0);
      const tCur = tGaia0 + phase * gaiaSpan;
      curveTools.update(phase,tGaia0,tGaia1);
      const chosen = curveTools.visitIndex;
      const bestI = oddity ? oddity.index : chosen >= 0 ? chosen : closestVisit(real,tCur,tGaia0,tGaia1);
      if (oddity && activeModelOverride) {
        if (oddity.readout !== -1) {
          el.lcFluxReadout.textContent = 'Measured Gaia visits';
          oddity.readout = -1;
        }
      } else {
        const cx = xOf(((oddity ? real.t_day[bestI] : tCur) - t0) / span);
        lcCtx.strokeStyle = 'rgba(232,196,122,0.72)';
        lcCtx.lineWidth = 1.05;
        lcCtx.beginPath(); lcCtx.moveTo(cx, padT); lcCtx.lineTo(cx, H - padB); lcCtx.stroke();
      }
      if (bestI >= 0 && !(oddity && activeModelOverride)) {
        const bt = real.t_day[bestI];
        const bg = real.flux_g[bestI];
        const bbp = real.flux_bp?.[bestI];
        const brp = real.flux_rp?.[bestI];
        lcCtx.fillStyle = '#e8c47a';
        lcCtx.beginPath(); lcCtx.arc(xOf((bt - t0) / span), yOf(bg), 4.0, 0, Math.PI * 2); lcCtx.fill();
        // A hollow point belongs to the illustration. The measured visit remains solid.
        const example=curveTools.example;
        if(Number.isFinite(example)&&example>=yMin&&example<=yMax){
          const x=xOf((bt-t0)/span);
          lcCtx.strokeStyle='#f8c679';
          lcCtx.lineWidth=1.5;
          lcCtx.beginPath();lcCtx.arc(x,yOf(example),5.7,0,Math.PI*2);lcCtx.stroke();
        }
        if (oddity) {
          if (oddity.readout !== bestI) {
            el.lcFluxReadout.textContent = formatGaiaDate(bt) + ' · G ' + bg.toFixed(3);
            oddity.readout = bestI;
          }
        } else {
          const deltaPct = (bg - 1.0) * 100;
          const dStr = Math.abs(deltaPct) < 0.4 ? 'normal' : `${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(0)}%`;
          const parts = [formatGaiaDate(bt), dStr];
          if (Number.isFinite(bbp)) parts.push(`Blue ${bbp.toFixed(2)}`);
          if (Number.isFinite(brp)) parts.push(`Red ${brp.toFixed(2)}`);
          el.lcFluxReadout.textContent = parts.join(' · ');
        }
      } else if (!oddity) {
        el.lcFluxReadout.textContent = `d${Math.round(tCur)}`;
      }

      // The reference stays on the exact measured row as the cursor moves.
      // Its brackets distinguish it from both detector and model rings.
      const sample=curveTools.markerFor(real);
      if(sample){
        const x=xOf((sample.day-t0)/span),y=yOf(sample.flux);
        lcCtx.save();
        lcCtx.beginPath();
        for(let side=-1;side<=1;side+=2){
          lcCtx.moveTo(x+side*4,y-6);
          lcCtx.lineTo(x+side*7.5,y-6);
          lcCtx.lineTo(x+side*7.5,y+6);
          lcCtx.lineTo(x+side*4,y+6);
        }
        lcCtx.lineJoin='round';
        lcCtx.lineWidth=3.5;lcCtx.strokeStyle='#050910';lcCtx.stroke();
        lcCtx.lineWidth=1.5;lcCtx.strokeStyle='#ffe1a3';lcCtx.stroke();
        lcCtx.restore();
        curveTools.revealMarker(y/H);
      }

      // Calendar / day axis
      lcCtx.fillStyle = 'rgba(242,240,234,0.44)';
      lcCtx.textAlign = 'left';
      lcCtx.fillText(lcZoomed && !oddity ? `d${Math.round(t0)}` : formatGaiaDate(t0), padL, H - 6);
      lcCtx.textAlign = 'center';
      lcCtx.fillText(formatGaiaDate((t0 + t1) * 0.5), padL + pw * 0.5, H - 6);
      lcCtx.textAlign = 'right';
      lcCtx.fillText(lcZoomed && !oddity ? `d${Math.round(t1)}` : formatGaiaDate(t1), W - padR, H - 6);
      lastLcPlotGeom = { W, H, padL, padR, padT, padB, pw, ph, t0, t1, tGaia0, tGaia1, yMin, yMax, real };
    } else if (getFluxAt) {
      // Fallback schematic profile when no epoch array is present
      const steps = 110;
      const drawBand = (key, color, width, dash = []) => {
        lcCtx.strokeStyle = color; lcCtx.lineWidth = width; lcCtx.setLineDash(dash);
        lcCtx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const f = getFluxAt(u, caseObj);
          if (i === 0) lcCtx.moveTo(xOf(u), yOf(f[key])); else lcCtx.lineTo(xOf(u), yOf(f[key]));
        }
        lcCtx.stroke(); lcCtx.setLineDash([]);
      };
      drawBand('rp', 'rgba(217,123,115,0.78)', 1.35, [2, 2]);
      drawBand('bp', 'rgba(142,200,246,0.82)', 1.35, [3, 2]);
      drawBand('g', '#f2f0ea', 1.9);
      const cx = xOf(phase);
      lcCtx.strokeStyle = 'rgba(232,196,122,0.75)'; lcCtx.lineWidth = 1.1;
      lcCtx.beginPath(); lcCtx.moveTo(cx, padT); lcCtx.lineTo(cx, H - padB); lcCtx.stroke();
      const cur = getFluxAt(phase, caseObj);
      el.lcFluxReadout.textContent = `G ${cur.g.toFixed(2)}× · BP ${cur.bp.toFixed(2)}×`;
    }
  }

  const scrubFromPointer = ev => {
    const rect = el.lcCanvas.getBoundingClientRect();
    const padL = 36, padR = 10;
    const rawU = Math.max(0, Math.min(1, (ev.clientX - rect.left - padL) / Math.max(1, rect.width - padL - padR)));
    let u = rawU;
    if (lastLcPlotGeom && lastLcPlotGeom.t1 > lastLcPlotGeom.tGaia1 + 1) {
      const tClick = lastLcPlotGeom.t0 + rawU * (lastLcPlotGeom.t1 - lastLcPlotGeom.t0);
      u = Math.max(0, Math.min(1, (tClick - lastLcPlotGeom.tGaia0) / Math.max(0.05, lastLcPlotGeom.tGaia1 - lastLcPlotGeom.tGaia0)));
    }
    el.phaseSlider.value = String(u);
    callbacks.onScrubPhase(u);
  };
  el.lcCanvas.addEventListener('pointerdown', ev => {
    if (oddity) return;
    curveTools.stop();
    lcScrubbing = true;
    callbacks.onScrubState?.(true);
    el.lcCanvas.setPointerCapture(ev.pointerId);
    scrubFromPointer(ev);
  });
  el.lcCanvas.addEventListener('pointermove', ev => {
    if (lcScrubbing) {
      if (el.lcHoverTip) el.lcHoverTip.hidden = true;
      scrubFromPointer(ev);
      return;
    }
    if (!el.lcHoverTip || !lastLcPlotGeom?.real) return;
    const g = lastLcPlotGeom;
    const rect = el.lcCanvas.getBoundingClientRect();
    const mx = (ev.clientX - rect.left)*g.W/rect.width;
    if (mx < g.padL || mx > g.W - g.padR) { el.lcHoverTip.hidden = true; return; }
    const tHover = g.t0 + ((mx - g.padL) / Math.max(1, g.pw)) * (g.t1 - g.t0);
    let bestI = -1, bestD = Infinity;
    const arr = g.real.t_day;
    for (let i = 0; i < arr.length; i++) {
      const t = arr[i];
      if (t < g.t0 || t > g.t1 || !Number.isFinite(g.real.flux_g?.[i])) continue;
      // Two visits on one day can share an x pixel but differ in brightness.
      const d = oddity ? Math.hypot((t - tHover) * g.pw / (g.t1 - g.t0),
        g.padT + (g.yMax - g.real.flux_g[i]) * g.ph / (g.yMax - g.yMin) - (ev.clientY - rect.top) * g.H / rect.height)
        : Math.abs(t - tHover);
      if (d < bestD || (d === bestD && i === curveTools.visitIndex)) { bestD = d; bestI = i; }
    }
    const sample=curveTools.markerFor(g.real);
    if(sample){
      const my=(ev.clientY-rect.top)*g.H/rect.height;
      const px=g.padL+(sample.day-g.t0)*g.pw/(g.t1-g.t0);
      const py=g.padT+(g.yMax-sample.flux)*g.ph/(g.yMax-g.yMin);
      if(Math.abs(px-mx)<=7&&Math.abs(py-my)<=7)bestI=sample.index;
    }
    if (bestI >= 0) {
      const px = g.padL + ((arr[bestI] - g.t0) / Math.max(0.05, g.t1 - g.t0)) * g.pw;
      if (Math.abs(px - mx) <= 14) {
        const bt = arr[bestI];
        const bg = g.real.flux_g[bestI];
        const bbp = g.real.flux_bp?.[bestI];
        const brp = g.real.flux_rp?.[bestI];
        const fov = g.real.fov?.[bestI];
        const ang = g.real.scan_angle?.[bestI];
        const fl = g.real.flags?.[bestI] ?? 0;
        const flTags = [];
        if ((fl & 1) || g.real.marked?.[bestI]) flTags.push('marked');
        if (fl & 4) flTags.push('blend');
        if (fl & 8) flTags.push('mpeak');
        if (fl & 16) flTags.push('gated');
        const parts = [`d${bt.toFixed(2)}`, gaiaDayToUtc(bt), `G ${bg.toFixed(3)}`];
        if (Number.isFinite(bbp)) parts.push(`BP ${bbp.toFixed(3)}`);
        if (Number.isFinite(brp)) parts.push(`RP ${brp.toFixed(3)}`);
        if (fov != null) parts.push(`FoV ${fov}`);
        if (Number.isFinite(ang)) parts.push(`${ang.toFixed(0)}°`);
        if (flTags.length) parts.push(`[${flTags.join(',')}]`);
        el.lcHoverTip.textContent = parts.join(' · ');
        el.lcHoverTip.hidden = false;
        return;
      }
    }
    el.lcHoverTip.hidden = true;
  });
  el.lcCanvas.addEventListener('pointerleave', () => { if (el.lcHoverTip) el.lcHoverTip.hidden = true; });
  const endLcScrub = () => {
    if (!lcScrubbing) return;
    lcScrubbing = false;
    callbacks.onScrubState?.(false);
  };
  el.lcCanvas.addEventListener('pointerup', endLcScrub);
  el.lcCanvas.addEventListener('pointercancel', endLcScrub);
  el.phaseSlider.addEventListener('pointerdown', () => {curveTools.stop();callbacks.onScrubState?.(true)});
  el.phaseSlider.addEventListener('pointerup', () => callbacks.onScrubState?.(false));
  el.phaseSlider.addEventListener('pointercancel', () => callbacks.onScrubState?.(false));
  el.phaseSlider.addEventListener('input', () => {curveTools.stop();callbacks.onScrubPhase(parseFloat(el.phaseSlider.value))});

  function formatRadiusShort(rSun) {
    if (!Number.isFinite(rSun)) return '';
    if (rSun >= 10) return `~${Math.round(rSun)}×`;
    if (rSun >= 1.0) return `~${rSun.toFixed(1)}×`;
    if (rSun >= 0.08) return `~${rSun.toFixed(2)}×`;
    return `~${rSun.toFixed(3)}×`;
  }

  // Unified top-left Star Class & Proportional Scale vs. Sun badge (single source of truth with 3D shader & framing)
  function updateScaleRefBadge(caseObj, fromFilm = false) {
    let badge = document.getElementById('scaleRefBadge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'scaleRefBadge';
      badge.className = 'scale-ref-badge';
      badge.hidden = true;
      badge.setAttribute('aria-hidden', 'true');
      document.getElementById('app')?.appendChild(badge);
    }
    const skip = fromFilm || !caseObj || caseObj.isContext || isActiveNucleus(caseObj) || caseObj.kind === 'black-hole'
      || caseObj.stageType === 'solar-home' || caseObj.stageType === 'black-hole'
      || caseObj.stageType === 'artefact-epsl' || caseObj.stageType === 'instrument-artefact'
      || caseObj.stageType === 'microlensing' || caseObj.heat_doubt;
    if (skip) {
      badge.hidden = true;
      return;
    }
    const phys = estimateStarPhysics(caseObj);
    if (!Number.isFinite(phys.teff)) {
      badge.hidden = true;
      return;
    }
    const tint = phys.swatchHex, told = !!caseObj.plain_en; // the class would be a guess of this page, and the report may name another
    const teffStr = phys.teff.toLocaleString('en-GB');
    const gradId = 'srbStarGrad';
    let svgInner = '';
    let line2 = '';

    if (phys.sizeKnown) {
      const rSun = phys.rSun;
      const rLbl = formatRadiusShort(rSun);
      line2 = `${rLbl} Sun wide · ~${teffStr} K`;
      if (rSun >= 2.2) {
        const starRpx = 21;
        const sunPx = Math.max(1.2, Math.min(9.5, starRpx / rSun));
        svgInner = `
          <circle cx="26" cy="27" r="${starRpx}" fill="url(#${gradId})" stroke="${tint}" stroke-width="1.15"/>
          <line x1="51" y1="27" x2="73" y2="27" stroke="rgba(242,240,234,0.30)" stroke-dasharray="2 2"/>
          <circle cx="84" cy="27" r="${sunPx.toFixed(1)}" fill="#ffede6" stroke="#e8c47a" stroke-width="0.8"/>
          <text x="84" y="13" text-anchor="middle" fill="#e8c47a" font-family="monospace" font-size="7.8">Sun 1×</text>
        `;
      } else if (rSun > 0.55) {
        const refMax = 15.5;
        const denom = Math.max(rSun, 1.0);
        const starPx = Math.max(6, (rSun / denom) * refMax);
        const sunPx = Math.max(6, (1.0 / denom) * refMax);
        svgInner = `
          <circle cx="28" cy="29" r="${starPx.toFixed(1)}" fill="url(#${gradId})" stroke="${tint}" stroke-width="1.1"/>
          <text x="28" y="10" text-anchor="middle" fill="${tint}" font-family="monospace" font-size="7.6">${told ? 'Star' : phys.spectral}</text>
          <circle cx="76" cy="29" r="${sunPx.toFixed(1)}" fill="#ffede6" fill-opacity="0.88" stroke="#e8c47a" stroke-width="1.05"/>
          <text x="76" y="10" text-anchor="middle" fill="#e8c47a" font-family="monospace" font-size="7.6">Sun 1×</text>
        `;
      } else {
        const sunRpx = 20;
        const starPx = Math.max(1.4, Math.min(11, sunRpx * rSun));
        const cross = rSun < 0.08
          ? `<line x1="78" y1="21" x2="78" y2="33" stroke="${tint}" stroke-width="0.7" opacity="0.65"/><line x1="72" y1="27" x2="84" y2="27" stroke="${tint}" stroke-width="0.7" opacity="0.65"/>`
          : '';
        svgInner = `
          <circle cx="26" cy="27" r="${sunRpx}" fill="#ffede6" fill-opacity="0.86" stroke="#e8c47a" stroke-width="1.05"/>
          <text x="26" y="30" text-anchor="middle" fill="#181410" font-family="monospace" font-size="7.4" font-weight="700">Sun</text>
          <line x1="50" y1="27" x2="68" y2="27" stroke="rgba(242,240,234,0.30)" stroke-dasharray="2 2"/>
          ${cross}
          <circle cx="78" cy="27" r="${starPx.toFixed(1)}" fill="${tint}"/>
          <text x="78" y="13" text-anchor="middle" fill="${tint}" font-family="monospace" font-size="7.8">${rLbl}</text>
        `;
      }
    } else {
      line2 = `Size uncertain · ~${teffStr} K`;
      svgInner = `
        <circle cx="26" cy="27" r="15" fill="url(#${gradId})" fill-opacity="0.45" stroke="${tint}" stroke-width="1.15" stroke-dasharray="3 2.5"/>
        <text x="26" y="31" text-anchor="middle" fill="#f2f0ea" font-family="monospace" font-size="12" font-weight="600">?</text>
      `;
    }

    const svgW = phys.sizeKnown ? 104 : 52;
    badge.innerHTML = `
      <svg viewBox="0 0 ${svgW} 54" width="${svgW}" height="54" aria-hidden="true">
        <defs>
          <radialGradient id="${gradId}" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.88"/>
            <stop offset="48%" stop-color="${tint}" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="${tint}" stop-opacity="0.38"/>
          </radialGradient>
        </defs>
        ${svgInner}
      </svg>
      <div class="srb-txt">
        <b>${told ? (caseObj.cause_kind === 'eclipsing' ? 'As if it were one star' : 'Size and heat') : escHtml(phys.fullCategory)}</b>
        <em>${escHtml(line2)}</em>
        <span>${told ? (phys.modelled ? 'From a model' : 'From its colour') + ' · dust can mislead it' : escHtml(phys.sizeNote)}</span>
      </div>
    `;
    badge.hidden = false;
  }

  let userTriedMorph = false;
  function updateOcculterOverlay(caseObj, fromFilm = false) {
    if (!el.occulterBadge || !el.hypOverrideBanner) return;
    if (!caseObj || caseObj.isContext || isActiveNucleus(caseObj)) {
      el.occulterBadge.hidden = true;
      el.hypOverrideBanner.hidden = true;
      return;
    }
    if (fromFilm) {
      el.occulterBadge.hidden = true;
      if (activeModelOverride) {
        el.hypOverrideBanner.classList.remove('is-observed');
        el.hypOverrideBanner.textContent = oddity ? 'Possible model · ' + oddity.model : `Possible model · ${MODEL_LABELS[activeModelOverride] || activeModelOverride} · Unconfirmed`;
        el.hypOverrideBanner.hidden = false;
      } else if (OBSERVATIONAL_DIP_STAGES.has(caseObj.stageType) && !caseObj.is_artefact) {
        el.hypOverrideBanner.classList.add('is-observed');
        el.hypOverrideBanner.textContent = oddity ? 'Gaia points · Illustrated shadow' : 'Gaia observation · Light curve';
        el.hypOverrideBanner.hidden = false;
      } else {
        el.hypOverrideBanner.hidden = true;
      }
      return;
    }
    if (activeModelOverride) {
      el.occulterBadge.hidden = true;
      // The question under the picture and the line in the panel already say that this is one idea among others.
      el.hypOverrideBanner.hidden = true;
      return;
    }
    el.hypOverrideBanner.hidden = true;
    const isObsDip = OBSERVATIONAL_DIP_STAGES.has(caseObj.stageType) && !caseObj.is_artefact && passesInFront(caseObj);
    const depth = Number.isFinite(caseObj.markedDepth) ? caseObj.markedDepth : (caseObj.g_depth || 0);
    if (isObsDip && depth > 0.0005) {
      const wPct = Math.round(Math.sqrt(Math.max(0, Math.min(1, depth))) * 100);
      const hasModels = !!(caseObj.hasCauses && !String(caseObj.stageType || '').startsWith('known-') && caseObj.competing_models?.length);
      const lead = caseObj.ztf_eb_badge
        ? `<b>Likely companion star</b> · ≥ ${wPct}% as wide`
        : `<b>Occulter: unknown</b> · ≥ ${wPct}% of star width`;
      const hint = hasModels ? ` <em>· Animate ↓</em>` : '';
      el.occulterBadge.innerHTML = lead + hint;
      el.occulterBadge.classList.toggle('is-clickable', hasModels);
      if (hasModels) el.occulterBadge.setAttribute('title', 'Click to preview competing physical 3D animations');
      else el.occulterBadge.removeAttribute('title');
      const srb = document.getElementById('scaleRefBadge');
      el.occulterBadge.classList.toggle('is-below-scale', !!(srb && !srb.hidden));
      el.occulterBadge.hidden = false;
    } else {
      el.occulterBadge.hidden = true;
    }
  }

  el.occulterBadge?.addEventListener('click', () => {
    if (!currentCase || currentCase.isContext) return;
    const firstModelBtn = el.caseHypBtns?.querySelector('.hyp-btn[data-model]:not([data-model=""])');
    if (firstModelBtn) firstModelBtn.click();
  });

  el.btnLcHelp?.addEventListener('click', () => {
    if (!el.lcHelpBox) return;
    const open = el.lcHelpBox.hidden;
    el.lcHelpBox.hidden = !open;
    el.btnLcHelp.classList.toggle('is-on', open);
    el.btnLcHelp.setAttribute('aria-expanded', String(open));
  });

  // Telescope cutouts share the viewer with the Gaia diagnostic plots.
  function lookbackText(distLy) {
    if (!Number.isFinite(distLy) || distLy <= 0) return '';
    const years = Math.round(distLy / 10) * 10;
    return `This light has travelled for about ${years.toLocaleString('en-GB')} years.`;
  }

  function telescopeAlt(field) {
    return `${field.publicId}. ${field.wavelength} from ${field.telescope}.`;
  }

  // Each picture gets its own element. A reused one keeps the last photograph
  // on the screen until the next has arrived, and reports late answers for it.
  // The old element gives up its request. The browser would join a new request
  // for the same file to it, so a silent one needs a moment to end first.
  const dropImage = {};
  function freshImage(name, src, alt, settle) {
    const image = document.createElement('img'), old = el[name];
    const silent = !old.complete;
    dropImage[name]?.();
    old.removeAttribute('src');
    let wanted = true, slow;
    // A closed card asks for nothing any more. A picture that has arrived stays.
    dropImage[name] = () => {
      wanted = false;
      clearTimeout(slow);
      if (!image.complete) image.removeAttribute('src');
    };
    image.id = el[name].id;
    image.alt = alt;
    if (settle) {
      slow = setTimeout(() => answer('stalled'), IMAGE_LIMIT);
      const answer = state => { if (wanted) settle(state); };
      image.addEventListener('load', () => { clearTimeout(slow); answer('ready'); });
      image.addEventListener('error', () => { clearTimeout(slow); answer('failed'); });
    }
    old.replaceWith(image);
    el[name] = image;
    const start = () => { if (wanted) image.src = src; };
    if (silent) setTimeout(start, 50);
    else start();
  }
  function showImage(src, alt, label, telescope) {
    el.pngDialog.setAttribute('aria-label', label);
    el.pngDialog.classList.toggle('is-telescope', telescope);
    freshImage('pngImg', src, alt);
    el.pngDialog.showModal();
    el.pngOverlay.scrollTop = 0;
  }

  // Every info panel reads in the same order: the name, one plain sentence, the
  // facts that matter most, the class of evidence and the next actions.
  // Everything else waits behind a labelled disclosure.
  // `subject` names the object. A visitor finds the line in the panel that opens.
  // What changes for the same object later also goes to the one status line. The answer
  // holds these words, because a longer message in the same moment takes their place.
  const say = text => { $('panelStatus').textContent = text; };
  function showEvidenceClass(node, info, subject = '') {
    if (!node) return '';
    node.hidden = !info;
    if (!info) { node.replaceChildren(); node.dataset.of = ''; return ''; }
    const same = node.dataset.of === subject, before = node.textContent;
    const label = document.createElement('b');
    label.textContent = info.label;
    const text = document.createElement('span');
    text.textContent = info.text;
    node.dataset.class = info.kind;
    node.dataset.of = subject;
    node.replaceChildren(label, ' ', text);
    if (!subject) return '';
    if (!same) say('');
    else if (before !== node.textContent && node.getClientRects().length) {
      const words = `${info.label}. ${info.text}`;
      say(`${subject}. ${words}`);
      return words;
    }
    return '';
  }
  function showFacts(node, facts) {
    if (!node) return;
    const list = (facts || []).filter(f => f?.v).slice(0, 3);
    node.replaceChildren(...list.map(f => made('div', 'sol-stat', made('small', '', f.k), made('b', '', f.v))));
    node.hidden = !list.length;
  }
  // The line below the picture follows the picture itself. Without a picture
  // there is nothing to enlarge.
  function showNebulaImage(state) {
    showEvidenceClass($('nebClass'), nebulaEvidence(state), activeNebula?.publicId);
    if (!el.btnNebZoomImg) return;
    el.btnNebZoomImg.hidden = state === 'failed' || state === 'stalled';
    el.btnNebZoomImg.disabled = state !== 'ready';
  }
  function showNebulaCard(neb) {
    if (!el.nebulaCard || !neb) return;
    activeNebula = neb;
    evidence.setNebula(neb);
    showNebulaImage('loading');
    if (el.nebImg) freshImage('nebImg', `${SITE.assetRoot}nebulae/${neb.file}`, telescopeAlt(neb), showNebulaImage);
    el.btnNebZoomImg?.setAttribute('aria-label', 'Enlarge image of ' + neb.publicId);
    if (el.nebTitle) el.nebTitle.textContent = neb.publicId;
    const latitude = `${neb.gal_b >= 0 ? '+' : ''}${neb.gal_b.toFixed(1)}`;
    showFacts($('nebStats'), [{ k: 'Distance', v: neb.distLabel }, { k: 'Size', v: neb.realSizeLy }]);
    if (el.nebMeta) el.nebMeta.textContent = `${neb.telescope} · ${neb.wavelength} · Galactic coordinates l ${neb.gal_l.toFixed(1)}°, b ${latitude}°`;
    if (el.nebLookback) el.nebLookback.textContent = lookbackText(neb.distLy);
    if (el.nebDesc) el.nebDesc.textContent = neb.summary || neb.shortName || '';
    if (el.nebCredit) el.nebCredit.innerHTML = telescopeCredit(neb, 'card');
    el.nebulaCard.hidden = false;
    el.nebulaCard.scrollTop = 0;
  }
  // The card and the space view load the image separately. The note is there
  // only while the space view lacks it.
  function updateNebulaNote(missing) {
    if (!activeNebula || !el.nebNote) return;
    const text = missing(activeNebula.id) ? 'The image has not arrived in the space view, so its place there is empty. Each new visit asks for it again.' : '';
    if (el.nebNote.textContent !== text) el.nebNote.textContent = text;
    el.nebNote.hidden = !text;
  }
  function hideNebulaCard() {
    keepFocus();
    activeNebula = null;
    dropImage.nebImg?.();
    if (el.nebulaCard) el.nebulaCard.hidden = true;
  }
  el.btnNebClose?.addEventListener('click', hideNebulaCard);
  el.btnNebZoomImg?.addEventListener('click', () => {
    if (!activeNebula || !el.pngDialog) return;
    el.pngNote.innerHTML = telescopeCredit(activeNebula, 'viewer');
    showImage(`${SITE.assetRoot}nebulae/${activeNebula.file}`, telescopeAlt(activeNebula),
      activeNebula.publicId + ' telescope image', true);
  });
  const stepNebula = (dir) => {
    if (!activeNebula) return;
    const i = DEEP_SKY_NEBULAE.findIndex(n => n.id === activeNebula.id);
    const next = DEEP_SKY_NEBULAE[(i + dir + DEEP_SKY_NEBULAE.length) % DEEP_SKY_NEBULAE.length];
    if (next) callbacks.onWarpToCase(next.id);
  };
  el.btnNebPrev?.addEventListener('click', () => stepNebula(-1));
  el.btnNebNext?.addEventListener('click', () => stepNebula(1));

  // Solar System Orbit-Focus Info Card
  // solarImage is the state of the picture on screen. solarLacks names what is not there, also behind the radar view of Venus
  // and the Cassini view of Jupiter.
  // solarMeasured says that measured rings or heights are on screen, not only the globe.
  let activeSolarKey = null, solarImage, solarLacks = '', solarMeasured = false;
  const solarView = () => viewSwitch[activeSolarKey]?.view ?? (solarMeasured ? 'measured' : '');
  const syncSolarClass = () => showEvidenceClass($('solClass'), solarEvidence(activeSolarKey, solarImage, getGlobalStarFilter(), solarView()),
    resolveSolarInfo(activeSolarKey)?.name);
  // Without its clouds Earth is still the real planet, but nothing may be said about their day.
  const lackOf = key => callbacks.missingPart?.(key) || (callbacks.clearSky?.(key) ? 'clouds' : '');
  // The images of a body can arrive, or fail, after its card has opened.
  function updateSolarImage(key, image) {
    if (key !== activeSolarKey) return;
    const lacks = lackOf(key), measured = !!callbacks.measured?.(key);
    if (image === solarImage && lacks === solarLacks && measured === solarMeasured) return;
    solarImage = image;
    solarLacks = lacks;
    solarMeasured = measured;
    showSolarText();
    if (key === 'sun') syncFilterBars();
    viewSwitch[key]?.show();
    syncSolarClass();
  }
  function setSolarOrbitPaused(paused) {
    if (!el.btnSolOrbit) return;
    const p = !!paused;
    el.btnSolOrbit.textContent = p ? 'Resume orbits' : 'Pause orbits';
    el.btnSolOrbit.classList.toggle('is-paused', p);
  }
  let daylightNotice=0;
  function resetEclipse(){
    if(daylightNotice)clearTimeout(daylightNotice);
    daylightNotice=0;
    if(el.solEclipse)el.solEclipse.hidden=true;
  }
  function updateMoonLight(key,light){
    if(!el.solEclipse)return;
    if(!light||key!==activeSolarKey||light.visibility>=.95){
      if(!daylightNotice&&!el.solEclipse.hidden)el.solEclipse.hidden=true;
      return;
    }
    const label=light.visibility>0?'Partial eclipse by '+light.parentName:'In '+light.parentName+'’s shadow';
    const timing=light.paused?'Orbits paused':light.secondsToLight>0?
      'First light in '+Math.ceil(light.secondsToLight)+' s':'Sun partly visible';
    const text=label+' · '+timing;
    if(el.solShadow.textContent!==text)el.solShadow.textContent=text;
    if(el.solEclipse.hidden)el.solEclipse.hidden=false;
    if(el.solDaylight.hidden)el.solDaylight.hidden=false;
  }
  el.solDaylight?.addEventListener('click',()=>{
    const advanced=callbacks.onDaylight?.(activeSolarKey);
    if(!(advanced>0))return;
    if(document.activeElement===el.solDaylight)el.btnSolOrbit?.focus({preventScroll:true});
    el.solDaylight.hidden=true;
    el.solShadow.textContent='Daylight · Orbital model advanced by '+Math.ceil(advanced)+' s';
    if(daylightNotice)clearTimeout(daylightNotice);
    daylightNotice=setTimeout(resetEclipse,3000);
  });
  // One rule for the keyboard. A panel that closes, or removes the button in
  // use, hands the focus to the panel in its place, otherwise to the view.
  const visitCard = $('visitCard'), visitRetry = $('btnVisitRetry');
  const panels = [visitCard, el.solarCard, el.nebulaCard, el.caseDrawer].filter(Boolean);
  const inPanel = node => panels.some(panel => panel.contains(node));
  const canFocus = node => !!node && node !== document.body && node.isConnected && node.getClientRects().length > 0;
  function focusPanel() {
    const close = panels.find(panel => !panel.hidden)?.querySelector('.neb-close, #btnCloseCase');
    (canFocus(close) ? close : $('view')).focus({ preventScroll: true });
  }
  function keepFocus() {
    if (!inPanel(document.activeElement)) return;
    // The next panel can open within the same frame. A visit in progress decides for itself.
    requestAnimationFrame(() => { if (!visitKey && !canFocus(document.activeElement)) focusPanel(); });
  }
  // A destination in the Solar System that is still loading, or did not open.
  const VISIT_TEXT = {
    loading: 'This view is loading. It opens as soon as it is ready.',
    failed: 'This view could not be opened. Try again, or stay here.'
  };
  let visitDelay = 0, visitKey = null, visitFrom = null, visitName = '';
  // Without a key the message ends: the visitor stays ('stay'), the view opens
  // ('open'), or the visitor has already gone somewhere else.
  // A few words beside a part of the film picture. x and y are shares of the picture. Without words they go.
  const noteEl = $('filmWords');
  let noteText = '', noteWide = 0, noteHigh = 0, noteFor = 0;
  function setFilmWords(text, x = 0, y = 0, light = 1, side = 'middle') {
    if (!noteEl || (!text && !noteText)) return;
    if (text !== noteText) { noteText = text; noteEl.textContent = text; noteEl.hidden = !text; noteWide = 0; }
    if (!text) return;
    // Behind the photo mode the words have no size. It is read again as soon as they are there, and when the window changes.
    if (!noteWide || noteFor !== window.innerWidth) { noteFor = window.innerWidth; noteWide = noteEl.offsetWidth; noteHigh = noteEl.offsetHeight; }
    // The words stay whole inside the picture, also on a narrow phone.
    const w = window.innerWidth, h = window.innerHeight, left = x * w - (side === 'left' ? 0 : noteWide / 2);
    noteEl.style.transform = `translate(${Math.max(12, Math.min(w - noteWide - 12, left)).toFixed(1)}px, ${Math.max(12, Math.min(h - noteHigh - 12, y * h)).toFixed(1)}px)`;
    noteEl.style.opacity = light.toFixed(3);
  }
  function showVisit(key, state) {
    clearTimeout(visitDelay);
    if (!key) { endVisit(state); return; }
    // Remember the control that asked for the visit, for a visitor who stays.
    const now = document.activeElement;
    if (!visitKey) visitFrom = null;
    if (now !== document.body && !visitCard.contains(now)) visitFrom = now;
    visitKey = key;
    const open = () => {
      const last = document.activeElement;
      // The panel only steps aside. It comes back if the visitor stays.
      if (el.solarCard) el.solarCard.hidden = true;
      if (el.nebulaCard) el.nebulaCard.hidden = true;
      const name = resolveSolarInfo(key)?.name ?? 'Solar System';
      $('visitTitle').textContent = name;
      $('visitText').textContent = VISIT_TEXT[state];
      visitRetry.hidden = state === 'loading';
      visitCard.hidden = false;
      visitName = name;
      say(`${name}. ${VISIT_TEXT[state]}`);
      if (inPanel(visitFrom) && (last === document.body || inPanel(last)) && !visitCard.contains(last)) $('btnVisitClose').focus({ preventScroll: true });
    };
    // A quick arrival needs no message.
    if (state === 'loading' && visitCard.hidden) visitDelay = setTimeout(open, 700);
    else open();
  }
  function endVisit(how) {
    if (!visitKey) return;
    const last = document.activeElement, from = visitFrom, name = visitName;
    const held = visitCard.contains(last) || last === document.body && inPanel(from);
    visitKey = visitFrom = null;
    visitName = '';
    visitCard.hidden = true;
    // After a quick arrival the line belongs to the panel, not to this message.
    if (name) say('');
    if (how === 'stay') {
      if (el.solarCard) el.solarCard.hidden = !activeSolarKey;
      if (el.nebulaCard) el.nebulaCard.hidden = !activeNebula;
      if (held && canFocus(from)) from.focus({ preventScroll: true });
      else if (held) focusPanel();
      return;
    }
    // The panel of the new place is open by the next frame, if it has one.
    requestAnimationFrame(() => {
      if (visitKey) return;
      if (el.solarCard?.hidden && activeSolarKey) hideSolarCard();
      if (el.nebulaCard?.hidden && activeNebula) hideNebulaCard();
      if (held && !canFocus(document.activeElement)) focusPanel();
      if (name && how === 'open') say(`${name}. This view is open.`);
    });
  }
  visitRetry.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    $('btnVisitClose').focus({ preventScroll: true });
    callbacks.onAnswerVisit?.(visitKey);
  });
  $('btnVisitClose').addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    callbacks.onAnswerVisit?.(null);
  });
  // Venus has three views and Jupiter has two. The words on the card follow the one on screen.
  const viewPanel = (key, onView) => ({
    onView,
    // The press comes between two frames, so the picture is asked for here.
    onShow: () => {
      solarImage = callbacks.pictureState?.(key) ?? solarImage;
      showSolarText();
      syncSolarClass();
    },
    say,
    onSound: () => callbacks.onUiSfx?.('filter')
  });
  const viewSwitch = {
    venus: el.solVenusView && bindVenusView(el.solVenusView, { hasClouds: key => !callbacks.missingPart?.(key), ...viewPanel('venus', id => callbacks.onVenusView?.(id)) }),
    jupiter: el.solJupiterView && bindJupiterView(el.solJupiterView, viewPanel('jupiter', id => callbacks.onJupiterView?.(id)))
  };
  // A body that is not on the card any more returns to its first view.
  function leaveViews(key) { for (const [body, view] of Object.entries(viewSwitch)) if (body !== key) view?.leave(); }
  function hideSolarCard() {
    keepFocus();
    resetEclipse();
    activeSolarKey = null;
    if (el.solarCard) el.solarCard.hidden = true;
    if (el.solStarFilter) el.solStarFilter.hidden = true;
    leaveViews();
    document.body.classList.remove('has-solar-focus');
  }
  function resolveSolarInfo(key) {
    if (!key) return null;
    if (SOLAR_INFO[key]) return SOLAR_INFO[key];
    if (typeof key === 'string' && key.startsWith('GIANT_POS_')) {
      const gid = key.slice(10);
      const g = SCALE_GIANTS_LIST.find(x => x.id === gid);
      if (!g) return null;
      return {
        name: g.name,
        badge: `Cosmic giant ${Number(g.rank)} of ${SCALE_GIANTS_LIST.length} · ${g.status}`,
        tagline: `${g.locLabel} · ${g.distLabel}`,
        stats: g.stats,
        // The highlight explains the drawing in the size comparison, not the map.
        summary: g.mapNote || g.note,
        highlight: 'The map shows only the place. Compare sizes opens a closer view.',
        giantId: g.id,
        children: []
      };
    }
    return null;
  }
  const solDetails = $('btnSolDetails');
  // Details start closed. Once a visitor opens or closes them, that choice
  // holds from place to place.
  let solDetailsOpen = false;
  function setSolDetails(open, hasMoons) {
    solDetails.setAttribute('aria-expanded', String(open));
    if (hasMoons !== undefined) solDetails.dataset.moons = String(hasMoons);
    solDetails.textContent = open ? 'Hide details' : solDetails.dataset.moons === 'true' ? 'Details and moons' : 'Show details';
    $('solExtras').hidden = !open;
    el.solarCard.classList.toggle('is-open', open);
    el.solarCard.scrollTop = 0;
  }
  solDetails.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    solDetailsOpen = solDetails.getAttribute('aria-expanded') !== 'true';
    setSolDetails(solDetailsOpen);
  });
  function showSolarCard(key, { orbitsPaused, isOrbit = true, image } = {}) {
    if (!el.solarCard) return;
    const info = resolveSolarInfo(key);
    if (!info) { hideSolarCard(); return; }
    keepFocus();
    resetEclipse();
    const beside = isOrbit || key === 'gaia' || key === 'earth';
    el.solarCard.classList.toggle('has-flight-details', beside);
    if (activeSolarKey !== key) setSolDetails(solDetailsOpen, info.children?.some(c => c.kind === 'moon') ?? false);
    activeSolarKey = key;
    hideNebulaCard();
    const isGiantPos = typeof key === 'string' && key.startsWith('GIANT_POS_');
    const isCos = COSMIC_CARD_SET.has(key) || isGiantPos;
    const chLbl = el.solChildrenWrap?.querySelector('.sol-children-lbl');
    if (chLbl) chLbl.textContent = isGiantPos ? 'Size comparison' : isCos ? (LENS_FIELDS.some(f=>f.id===key)?'Explore further':'Nearby in space') : 'In this system';
    document.body.classList.toggle('has-solar-focus', !!isOrbit);
    markMissionVisited(key);
    if (el.solBadge) el.solBadge.textContent = info.badge || 'Solar System';
    if (el.btnSolParent) {
      if (info.giantId) {
        el.btnSolParent.textContent = 'Compare sizes ↗';
        el.btnSolParent.dataset.stop = `GIANT:${info.giantId}`;
        el.btnSolParent.hidden = false;
      } else if (info.parent && info.parentLabel) {
        el.btnSolParent.textContent = `↑ ${info.parentLabel}`;
        el.btnSolParent.dataset.stop = info.parent;
        el.btnSolParent.hidden = false;
      } else {
        el.btnSolParent.hidden = true;
      }
    }
    if (el.solTitle) el.solTitle.textContent = info.name;
    if (el.solTagline) el.solTagline.textContent = info.tagline || '';
    solarImage = image ?? callbacks.pictureState?.(key);
    solarLacks = lackOf(key);
    solarMeasured = !!callbacks.measured?.(key);
    leaveViews(key);
    viewSwitch[key]?.show();
    showSolarText();
    if (el.solStarFilter) el.solStarFilter.hidden = key !== 'sun';
    syncStarFilterUi();
    // The buttons stay while the card of the same place opens again, for example on arrival.
    if (el.solChildrenWrap && el.solChildren && el.solChildren.dataset.of !== key) {
      el.solChildren.dataset.of = key;
      const kids = info.children || [];
      if (kids.length) {
        el.solChildren.innerHTML = '';
        for (const c of kids) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'sol-chip' + (c.kind === 'mission' ? ' is-mission' : '');
          b.textContent = c.label;
          b.addEventListener('click', () => {
            callbacks.onUiSfx?.('filter');
            callbacks.onFreeStop?.(c.key);
          });
          el.solChildren.appendChild(b);
        }
        el.solChildrenWrap.hidden = false;
      } else {
        el.solChildren.innerHTML = '';
        el.solChildrenWrap.hidden = true;
      }
    }
    if (el.btnSolOrbit) el.btnSolOrbit.hidden = !isOrbit;
    if (typeof orbitsPaused === 'boolean') setSolarOrbitPaused(orbitsPaused);
    if (el.solarCard) el.solarCard.hidden = false;
  }
  const stepSolarBody = (dir) => {
    if (!activeSolarKey) return;
    if (activeSolarKey.startsWith('GIANT_POS_')) {
      const ids = SCALE_GIANTS_LIST.filter(g => g.flyKey && g.flyKey.startsWith('GIANT_POS_')).map(g => g.flyKey);
      const i = ids.indexOf(activeSolarKey);
      const next = ids[((i < 0 ? 0 : i) + dir + ids.length) % ids.length];
      if (next) { callbacks.onUiSfx?.('filter'); callbacks.onFreeStop?.(next); }
      return;
    }
    const isCos = COSMIC_CARD_SET.has(activeSolarKey);
    const info = SOLAR_INFO[activeSolarKey];
    let list = isCos ? COSMIC_CARD_ORDER : SOLAR_PLANET_ORDER;
    if (!isCos && info?.parent && SOLAR_INFO[info.parent]?.children?.length > 1) {
      const kids = SOLAR_INFO[info.parent].children.map(c => c.key);
      if (kids.includes(activeSolarKey)) list = kids;
    }
    const i = list.indexOf(activeSolarKey);
    const next = list[((i < 0 ? 0 : i) + dir + list.length) % list.length];
    if (next && next !== activeSolarKey) {
      callbacks.onUiSfx?.('filter');
      if (isCos) callbacks.onWarpToCase?.(next);
      else callbacks.onFreeStop?.(next);
    }
  };
  el.btnSolClose?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    if (callbacks.onClearSolarFocus) callbacks.onClearSolarFocus();
    else hideSolarCard();
  });
  el.btnSolParent?.addEventListener('click', () => {
    const t = el.btnSolParent.dataset.stop;
    if (!t) return;
    callbacks.onUiSfx?.('filter');
    if (t.startsWith('GIANT:')) {
      hideSolarCard();
      callbacks.onWarpToCase?.(t, true);
    } else {
      callbacks.onFreeStop?.(t);
    }
  });
  el.btnSolPrev?.addEventListener('click', () => stepSolarBody(-1));
  el.btnSolNext?.addEventListener('click', () => stepSolarBody(1));
  el.btnSolOrbit?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    const p = callbacks.onToggleSolarOrbits?.();
    if (typeof p === 'boolean') setSolarOrbitPaused(p);
  });
  el.btnFreeAlphaCen?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); callbacks.onVisitAlphaCen?.(); });
  el.btnVisitAlphaCen?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); callbacks.onVisitAlphaCen?.(); });
  // Around Sagittarius A* the view decides what is measured and where scrolling out leads.
  let centreScale = 'close';
  let nearStar = false;
  const syncCaseClass = () => {
    const measured = !!currentCase && resolveLc(currentCase)?.t_day?.length > 0;
    const words = showEvidenceClass(el.caseClassLine, currentCase && caseEvidence(currentCase, {
      model: activeModelOverride, alpha: activeAcMode, giant: activeGiantId, centre: centreScale,
      image: currentCase.isHome ? sunImageState(getGlobalStarFilter()) : giantImage,
      filter: getGlobalStarFilter(), measured, near: nearStar,
      proxima: { view: getShownProximaView(), image: proximaClimateState(getShownProximaView()) }
    }), el.caseName.textContent);
    showEvidenceClass(el.caseClassSecond, secondEvidence(currentCase, { centre: centreScale, alpha: activeAcMode, model: activeModelOverride, measured, near: nearStar }));
    el.caseHint.textContent = currentCase?.id === 'SGR_A' && centreScale === 'close'
      ? 'Drag to orbit · Scroll out to the stars around it' : 'Drag to orbit · Scroll out to leave';
    return words;
  };
  // Close to a star the line speaks about its surface, and the chart moves to the second line.
  function setNearStar(near) {
    if (near === nearStar) return;
    nearStar = near;
    if (currentCase) syncCaseClass();
  }
  function syncCentreScale(state) {
    const scale = state?.view === 'orbits' ? 'orbits' : 'close';
    if (scale === centreScale) return;
    centreScale = scale;
    syncCaseClass();
  }

  // The longer text starts closed. Once a visitor unfolds or folds it, that
  // choice holds from object to object.
  let aboutOpen = false;
  function showAbout(title, parts) {
    const list = parts.filter(Boolean);
    el.caseAboutAcc.hidden = !list.length;
    el.caseAboutHead.textContent = title;
    el.caseAbout.replaceChildren(...list.map(text => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    }));
    el.caseAboutAcc.open = aboutOpen;
  }
  el.caseAboutHead.addEventListener('click', () => { aboutOpen = !el.caseAboutAcc.open; });

  const AC_TOUR_ORDER = ['full', 'a', 's1', 'b', 'proxima', 'pd', 'pb', 'pc'];
  const AC_ACTIONS = {
    full: 'See the whole system', ab: 'See A and B together', a: 'Visit star A', s1: 'See the possible planet',
    proxima: 'Visit Proxima', pd: 'Visit Proxima d', pb: 'Visit Proxima b'
  };
  // Two good next steps from each view. All nine views stay in the list below.
  const AC_NEXT = {
    full: ['proxima', 'ab'], ab: ['proxima', 'full'], a: ['ab', 's1'], s1: ['ab', 'a'], b: ['ab', 'proxima'],
    proxima: ['pb', 'pd'], pd: ['pb', 'proxima'], pb: ['proxima', 'pd'], pc: ['proxima', 'pb']
  };
  let activeAcMode = 'full';
  function setAlphaOrbitsPaused(paused) {
    el.btnAcOrbit.textContent = paused ? 'Resume orbits' : 'Pause orbits';
  }
  // The block for the three views of Proxima b is built once and stays in place, so the focus stays on the chosen button.
  // It opens the card there. Each line of evidence follows what it speaks about: the picture first, then the measured facts.
  let proximaViews = null, proximaState = '';
  function showProximaViews(on) {
    if (on && !proximaViews) {
      proximaViews = createProximaViews({ onChange: () => callbacks.onUiSfx?.('filter') });
      el.caseClassLine.before(proximaViews.root);
    }
    if (!proximaViews) return;
    proximaViews.root.hidden = !on;
    (on ? el.caseClassSecond : el.caseRatio).before(el.caseFacts);
    if (on) proximaState = proximaViews.sync();
  }
  function showAlphaWords(body, system) {
    el.caseIntro.textContent = body ? body.tagline : system.lead;
    showAbout(body ? 'About ' + body.name : 'About the orbits',
      body ? [body.note, body.highlight] : [system.summary, system.hypothesis]);
  }
  // The engine calls this whenever Proxima b changes. The words then name the planet on screen.
  function syncProximaCard() {
    evidence.renewProxima();
    if (!currentCase?.isAlphaCen || activeAcMode !== 'pb' || !proximaViews) return;
    const body = proximaWords(currentCase.worlds.find(item => item.id === 'pb')), news = [], state = proximaViews.sync();
    if (el.caseIntro.textContent !== body.tagline) { showAlphaWords(body); news.push(body.tagline); }
    if (state !== proximaState) { proximaState = state; news.push(state); }
    const evidenceWords = syncCaseClass();
    if (news.join('')) say([body.name + '.', ...news, evidenceWords].filter(Boolean).join(' '));
  }
  function renderAlphaCenCard() {
    const system = currentCase?.isAlphaCen ? currentCase : null;
    showProximaViews(!!system && activeAcMode === 'pb');
    for (const node of [el.acFocusWrap, el.btnAcFirst, el.btnAcSecond, el.btnAcOrbit]) node.hidden = !system;
    el.caseCrumb.hidden = true;
    if (!system) return;
    const body = proximaWords(system.worlds.find(item => item.id === activeAcMode));
    el.caseCrumb.hidden = !body;
    el.casePubId.textContent = body ? `${body.status} · ${body.aka}` : '';
    el.caseName.textContent = body ? body.name : system.publicId;
    showAlphaWords(body, system);
    el.caseMetric.parentElement.hidden = !!body;
    showFacts(el.caseFacts, body?.stats);
    const place = alphaCenPlace(activeAcMode);
    showCaseFacts(contextFacts(place));
    el.caseId.textContent = place.placeLabel;
    showExtLinks(place, true);
    const [first, second] = AC_NEXT[activeAcMode] || AC_NEXT.full;
    for (const [button, mode] of [[el.btnAcFirst, first], [el.btnAcSecond, second]]) {
      button.dataset.ac = mode;
      button.textContent = AC_ACTIONS[mode];
    }
    for (const b of el.acFocusRow.querySelectorAll('[data-ac]')) {
      const on = b.dataset.ac === activeAcMode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const at = AC_TOUR_ORDER.indexOf(activeAcMode);
    el.caseCounter.textContent = at > 0 ? `${at} of ${AC_TOUR_ORDER.length - 1}` : activeAcMode === 'ab' ? 'A and B' : 'Whole system';
    updateCaseStarFilterVisibility();
    syncCaseClass();
  }
  // The engine also calls this after a click on a body in the view.
  function setAlphaCenFocus(mode) {
    if (!currentCase?.isAlphaCen) return;
    const changed = activeAcMode !== (mode || 'full');
    activeAcMode = mode || 'full';
    renderAlphaCenCard();
    if (changed) say(`${el.caseName.textContent}. ${el.caseIntro.textContent}`);
  }
  function chooseAlphaBody(mode) {
    callbacks.onUiSfx?.('filter');
    setAlphaCenFocus(mode);
    callbacks.onSetAlphaCenFocus?.(mode);
  }
  function stepAlphaBody(dir) {
    const count = AC_TOUR_ORDER.length;
    // The pair is not a stop of its own. Stepping from it starts at the overview.
    const at = Math.max(0, AC_TOUR_ORDER.indexOf(activeAcMode));
    chooseAlphaBody(AC_TOUR_ORDER[(at + dir + count) % count]);
  }
  for (const host of [el.acFocusRow, el.caseActions, el.caseCrumb]) {
    host.addEventListener('click', ev => {
      const b = ev.target.closest('[data-ac]');
      if (!b) return;
      chooseAlphaBody(b.dataset.ac);
      // The way back disappears on the overview, so focus moves to the next step.
      if (b === el.caseCrumb) el.btnAcFirst.focus({ preventScroll: true });
    });
  }
  el.btnAcOrbit.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    setAlphaOrbitsPaused(!!callbacks.onToggleAlphaCenOrbits?.());
  });

  // Top 20 Cosmic Giants 1:1 Scale Studio UI (clean rail + dropdown + visual ratio bar + live ruler)
  let activeGiantId = 'stephenson2_18';
  let activeGiantTier = 'all';
  let giantImage = null;
  let lastRulerSig = '';
  let rulerBarEl = null;
  function giantMatchesTier(g, tier) {
    if (tier === 'all') return true;
    if (tier === 'star') return g.tier === 'star' || g.tier === 'planet';
    if (tier === 'bh') return g.tier === 'bh';
    return g.tier === 'nebula' || g.tier === 'galaxy' || g.tier === 'jet' || g.tier === 'web';
  }
  function syncGiantTier() {
    for (const b of el.giantsTierRow.querySelectorAll('[data-gtier]')) {
      const on = b.dataset.gtier === activeGiantTier;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }
  function renderGiantsNav() {
    if (el.giantsRail) {
      el.giantsRail.innerHTML = SCALE_GIANTS_LIST.map(g => {
        const cls = g.tier === 'bh' ? 'is-bh' : (g.tier === 'web' || g.tier === 'jet' || g.tier === 'galaxy' || g.tier === 'nebula') ? 'is-deep' : 'is-star';
        const act = g.id === activeGiantId ? ' is-active' : '';
        const dim = giantMatchesTier(g, activeGiantTier) ? '' : ' is-dim';
        return `<button type="button" tabindex="-1" class="g-dot ${cls}${act}${dim}" data-giant="${escHtml(g.id)}" title="${Number(g.rank)}. ${escHtml(g.name)} (${escHtml(g.diamLabel)})"></button>`;
      }).join('');
    }
    if (el.giantsSelect) {
      const items = SCALE_GIANTS_LIST.filter(g => giantMatchesTier(g, activeGiantTier));
      el.giantsSelect.innerHTML = items.map(g =>
        `<option value="${escHtml(g.id)}"${g.id === activeGiantId ? ' selected' : ''}>${Number(g.rank)}. ${escHtml(g.name)} (${escHtml(g.diamLabel.replace(/\s*\(.*/, ''))})</option>`
      ).join('');
    }
  }
  function renderGiantsCard(id) {
    const show = !!currentCase?.isScaleGiants;
    for (const node of [el.giantsWrap, el.giantsTierRow]) node.hidden = !show;
    if (!show) {
      el.caseRatio.hidden = el.btnGiantFly.hidden = true;
      updateGiantsRuler(null);
      return;
    }
    const g = SCALE_GIANTS_LIST[Math.max(0, SCALE_GIANTS_LIST.findIndex(item => item.id === id))];
    if (g.id !== activeGiantId) giantImage = null;
    activeGiantId = g.id;
    el.giantsCounter.textContent = `${Number(g.rank)} of ${SCALE_GIANTS_LIST.length}`;
    el.casePubId.textContent = `${g.tierLabel} · ${g.distLabel}`;
    el.caseName.textContent = g.name;
    el.caseIntro.textContent = g.tagline;
    el.caseMetric.parentElement.hidden = true;
    showFacts(el.caseFacts, g.stats);
    const rb = g.ratio;
    el.caseRatio.hidden = !rb;
    if (rb) {
      const heroW = rb.invert ? Math.max(3, rb.refPct) : 100;
      const refW = rb.invert ? 100 : Math.max(rb.magnified ? 1.8 : 2.5, rb.refPct);
      const row = (name, width, colour) => {
        const bar = made('i');
        Object.assign(bar.style, { width: width + '%', background: colour });
        return made('div', 'g-ratio-row', made('span', '', name), made('div', 'g-bar', bar));
      };
      el.caseRatio.replaceChildren(
        made('div', 'g-ratio-head', made('span', '', 'Relative size'), made('b', '', rb.ratioText)),
        row(g.short, heroW, '#f0cf88'),
        row(rb.ref + (rb.magnified ? ' (bar magnified)' : ''), refW, rb.color || '#7ec8ff'));
    }
    el.btnGiantFly.hidden = !g.flyKey;
    el.btnGiantFly.dataset.giantFly = g.flyKey || '';
    el.caseActions.hidden = !g.flyKey;
    showAbout('About ' + g.name.replace(/ \(.+\)$|\?$/, '').replace(/^The /, 'the '), [g.note, g.highlight]);
    showCaseFacts([['Based on', g.status], ['Distance', g.distLabel], ['Location', g.locLabel], ['Size', g.diamLabel]]);
    updateCaseStarFilterVisibility();
    syncStarFilterUi();
    syncCaseClass();
    renderGiantsNav();
  }
  function updateGiantsRuler(state) {
    if (!el.giantsRuler) return;
    // The view reports whether the image of the chosen object is there.
    const image = state?.id === activeGiantId ? state.image : null;
    if (image !== giantImage) {
      giantImage = image;
      if (currentCase?.isScaleGiants) { syncCaseClass(); if (activeGiantId === 'sun') syncFilterBars(); }
    }
    // Close to the surface of a star no ruler fits the view.
    if (state?.near) state = null;
    if (!state) {
      if (!el.giantsRuler.hidden) { el.giantsRuler.hidden = true; lastRulerSig = ''; }
      return;
    }
    const sig = `${state.span}|${state.mid}|${state.note}|${state.credit}|${(state.items || []).map(x => x.label + x.sub + x.dashed).join(',')}`;
    if (sig !== lastRulerSig) {
      lastRulerSig = sig;
      const chip = it => {
        const mark = made('i');
        Object.assign(mark.style, it.dashed ? { borderTop: '2px dashed ' + it.color, background: 'none', height: '0', borderRadius: '0' } : { background: it.color });
        return made('span', 'gr-chip' + (it.isHero ? ' is-hero' : ''), mark, made('b', '', it.label), ' ', made('em', '', it.sub || ''));
      };
      const items = state.items || [];
      // The panel already names the object itself, in its title and its facts.
      el.giantsLegend.replaceChildren(...items.filter(it => !it.isHero).map(chip));
      rulerBarEl = made('div', 'gr-caliper', made('span', 'gr-t gr-t0', '0'), made('span', 'gr-t gr-tm', state.mid), made('span', 'gr-t gr-t1', state.span));
      rulerBarEl.style.width = `${Math.round(state.pxW)}px`;
      el.giantsRuler.replaceChildren(made('div', 'gr-legend', ...items.map(chip)),
        made('div', 'gr-bar-wrap', rulerBarEl, made('span', 'gr-note', state.note)),
        ...state.credit ? [made('div', 'gr-credit', state.credit)] : []);
    } else if (rulerBarEl) {
      rulerBarEl.style.width = `${Math.round(state.pxW)}px`;
    }
    if (el.giantsRuler.hidden) {
      el.giantsRuler.hidden = false;
      placeGiantsRuler();
    }
  }
  // On an upright phone the drawer is a sheet along the bottom, and the ruler
  // stands on its upper edge. Offsets ignore the slide of an opening sheet.
  function placeGiantsRuler() {
    if (el.giantsRuler.hidden) return;
    const { offsetWidth, offsetTop } = el.caseDrawer;
    const sheet = offsetWidth > innerWidth * 0.7 && offsetTop > innerHeight * 0.25;
    // An open sheet leaves room for the scale and the credit. The sheet itself then lists the names,
    // because the view labels only the outer guides.
    const tight = sheet && offsetTop < innerHeight * 0.6;
    el.giantsRuler.classList.toggle('is-tight', tight);
    el.giantsLegend.hidden = !tight;
    el.giantsRuler.style.setProperty('--sheet', sheet ? innerHeight - offsetTop + 'px' : '0px');
  }
  function stepGiant(dir) {
    callbacks.onUiSfx?.('filter');
    const items = SCALE_GIANTS_LIST.filter(g => giantMatchesTier(g, activeGiantTier));
    if (!items.length) return;
    const cur = Math.max(0, items.findIndex(g => g.id === activeGiantId));
    setGiantFocus(items[(cur + dir + items.length) % items.length].id);
  }
  function setGiantFocus(id) {
    renderGiantsCard(id);
    say(`${el.caseName.textContent}. ${el.caseIntro.textContent}`);
    callbacks.onSetAlphaCenFocus?.(activeGiantId);
  }
  el.btnGiantPrev?.addEventListener('click', () => stepGiant(-1));
  el.btnGiantNext?.addEventListener('click', () => stepGiant(1));
  function updateCaseStarFilterVisibility(isFilm = document.body.classList.contains('from-film')) {
    if (!el.starFilterBar || !currentCase) return;
    syncCaseStarFilter(isFilm);
    el.caseViewAcc.hidden = [el.starFilterBar, el.giantsTierRow, el.btnAcOrbit].every(node => node.hidden);
  }
  function syncCaseStarFilter(isFilm) {
    if (isFilm) { el.starFilterBar.hidden = true; return; }
    if (currentCase.isScaleGiants) {
      const g = SCALE_GIANTS_LIST.find(x => x.id === activeGiantId);
      el.starFilterBar.hidden = !g || g.tier !== 'star';
      return;
    }
    if (currentCase.isAlphaCen) {
      const isPlanet = activeAcMode === 's1' || activeAcMode === 'pd' || activeAcMode === 'pb' || activeAcMode === 'pc';
      el.starFilterBar.hidden = isPlanet;
      return;
    }
    const stageStr = String(activeModelOverride || currentCase.stageType || currentCase.kind || '');
    const nonStar = !!(isActiveNucleus(currentCase) || currentCase.isBlackHole || currentCase.isNebula || /black-hole|\bbh\b|nebula|artefact|microlensing/i.test(stageStr));
    el.starFilterBar.hidden = nonStar;
  }
  // The words on the card follow the picture beside them. The Sun brings a text for each filter and for each of its
  // stand-ins, Venus one for the radar view and Jupiter one for the map by Cassini. Neither of these
  // two views needs the first map of its planet. Saturn, Mars and the Moon speak of measurements only while those are on screen. For every other missing
  // map or model a note says what stands in. The note also opens the field notes.
  function showSolarText() {
    const key = activeSolarKey, info = resolveSolarInfo(key);
    let view = solarLacks === 'clouds' ? 'clear' : solarView();
    if (key === 'sun') {
      const filter = getGlobalStarFilter(), corona = filter === 'coronagraph';
      const source = corona ? sunCoronaSource() : solarImage === 'ready' ? 'photo' : solarImage === 'loading' ? 'loading' : 'missing';
      view = source === 'photo' ? filter : (corona ? 'corona_' : filter + '_') + source;
    }
    // The card of a neighbour galaxy says itself that a painted model stands in, and whether its map is still on its way.
    const { summary, highlight } = { ...info, ...info.views?.[view] }, painted = solarLacks === 'painted' || solarLacks === 'awaited';
    const note = !solarLacks || view === 'radar' || view === 'cassini' ? '' : solarLacks === 'photo' ? summary + ' ' + highlight : painted || view === 'clear' ? highlight : missingNote(key, info.name, solarLacks);
    // The field notes explain the measured rings and heights, so they also say when these are missing.
    evidence.setSolar(key, info.name, [note, view !== 'measured' && info.views?.measured?.without].filter(Boolean).join(' '));
    showFacts(el.solStats, info.stats);
    if (el.solSummary) el.solSummary.textContent = summary || '';
    if (el.solHighlight) {
      el.solHighlight.textContent = (key === 'sun' ? '' : note) || highlight || '';
      el.solHighlight.hidden = !el.solHighlight.textContent;
    }
  }
  const SUN_CORONA_TAGS = {
    photo: 'Eclipse photo, 8 April 2024 · C. Liefke, CC BY 4.0',
    loading: 'Model of the corona · eclipse photo is loading',
    missing: 'Model of the corona · eclipse photo not available',
    pole: 'Model of the corona · no eclipse photo from above a pole',
    open: 'The disc is not covered from here'
  };
  const filtersSun = bar => bar === el.solStarFilter || (currentCase?.isScaleGiants ? activeGiantId === 'sun' : currentCase?.id === 'SUN');
  // Every change of the filter comes through here, also a reset by the view, and
  // so does every change of the images of the Sun. Each filter has its own.
  function syncStarFilterUi() {
    if (activeSolarKey === 'sun') {
      solarImage = sunImageState(getGlobalStarFilter());
      solarLacks = callbacks.missingPart?.('sun') || '';
      showSolarText();
    }
    if (activeGiantId === 'sun') giantImage = sunImageState(getGlobalStarFilter());
    syncSolarClass();
    if (currentCase) syncCaseClass();
    syncFilterBars();
  }
  function syncFilterBars() {
    const mode = getGlobalStarFilter();
    const isHa = mode === 'halpha';
    const isCor = mode === 'coronagraph';
    for (const bar of [el.starFilterBar, el.solStarFilter]) {
      if (!bar) continue;
      const tagTxt = isHa ? '656.3 nm · narrowband chromosphere'
        : !isCor ? '' : filtersSun(bar) ? SUN_CORONA_TAGS[sunCoronaSource()] : 'Illustrated corona · dashed line = edge of the star';
      bar.classList.toggle('is-halpha', isHa);
      bar.classList.toggle('is-cor', isCor);
      for (const b of bar.querySelectorAll('[data-sfilter]')) {
        const on = b.dataset.sfilter === mode;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      const tag = bar.querySelector('.sf-tag');
      if (tag) { tag.textContent = tagTxt; tag.hidden = !tagTxt; }
    }
  }
  for (const bar of [el.starFilterBar, el.solStarFilter]) {
    bar?.addEventListener('click', ev => {
      const b = ev.target.closest?.('[data-sfilter]');
      if (!b) return;
      callbacks.onUiSfx?.('filter');
      setGlobalStarFilter(b.dataset.sfilter);
      if (b.dataset.sfilter === 'coronagraph' && filtersSun(bar)) void ensureSunCorona(); // also after a failed request
      syncStarFilterUi();
    });
  }
  el.giantsSelect?.addEventListener('change', () => {
    callbacks.onUiSfx?.('filter');
    setGiantFocus(el.giantsSelect.value);
  });
  el.giantsRail?.addEventListener('click', ev => {
    const b = ev.target.closest?.('[data-giant]');
    if (!b) return;
    callbacks.onUiSfx?.('filter');
    setGiantFocus(b.dataset.giant);
  });
  el.giantsTierRow?.addEventListener('click', ev => {
    const b = ev.target.closest?.('[data-gtier]');
    if (!b) return;
    callbacks.onUiSfx?.('filter');
    activeGiantTier = b.dataset.gtier || 'all';
    syncGiantTier();
    const items = SCALE_GIANTS_LIST.filter(g => giantMatchesTier(g, activeGiantTier));
    if (items.length && !items.some(g => g.id === activeGiantId)) setGiantFocus(items[0].id);
    else renderGiantsNav();
  });
  el.btnGiantFly.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    const key = el.btnGiantFly.dataset.giantFly;
    if (key === 'SGR_A' || key === 'M31' || key === 'LMC') callbacks.onWarpToCase?.(key);
    else callbacks.onFreeStop?.(key);
  });

  function setDrawerTab(tab) {
    activeDrawerTab = tab === 'data' ? 'data' : 'story';
    if (el.btnTabStory) {
      el.btnTabStory.classList.toggle('is-active', activeDrawerTab === 'story');
      el.btnTabStory.setAttribute('aria-selected', String(activeDrawerTab === 'story'));
    }
    if (el.btnTabData) {
      el.btnTabData.classList.toggle('is-active', activeDrawerTab === 'data');
      el.btnTabData.setAttribute('aria-selected', String(activeDrawerTab === 'data'));
    }
    if (el.casePaneStory) el.casePaneStory.hidden = activeDrawerTab !== 'story';
    if (el.casePaneData) el.casePaneData.hidden = activeDrawerTab !== 'data';
  }
  el.btnTabStory?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); setDrawerTab('story'); });
  el.btnTabData?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); setDrawerTab('data'); });

  function showExtLinks(caseObj, isCtx) {
    const html = buildExtLinksHtml(caseObj, isCtx);
    el.caseExtLinks.innerHTML = html;
    el.caseExtLinks.hidden = !html;
  }
  function buildExtLinksHtml(caseObj, isCtx) {
    const links = [];
    const hasEq = Number.isFinite(caseObj.ra_deg) && Number.isFinite(caseObj.dec_deg);
    const byName = name => ['SIMBAD', `https://simbad.cds.unistra.fr/simbad/sim-basic?Ident=${encodeURIComponent(name)}`];
    const raS = hasEq ? caseObj.ra_deg.toFixed(6) : '';
    const decS = hasEq ? caseObj.dec_deg.toFixed(6) : '';
    if (hasEq) {
      links.push(['ESASky', `https://sky.esa.int/esasky/?target=${raS}%20${decS}&hips=DSS2+color&fov=0.05&cooframe=J2000`]);
      links.push(['Aladin', `https://aladin.cds.unistra.fr/AladinLite/?target=${encodeURIComponent(raS + ' ' + decS)}&fov=0.05&survey=P%2FDSS2%2Fcolor`]);
      // A nearby star has moved out of a small search field since J2000, so its name finds it.
      links.push(caseObj.simbadName ? byName(caseObj.simbadName) : ['SIMBAD', `https://simbad.cds.unistra.fr/simbad/sim-coo?Coord=${encodeURIComponent(raS + ' ' + decS)}&Radius=5&Radius.unit=arcsec`]);
    } else if (caseObj.simbadIdent || caseObj.source_id) {
      links.push(byName(caseObj.simbadIdent || `Gaia DR3 ${caseObj.source_id}`));
    }
    if (caseObj.source_id && !isCtx) {
      links.push(['VizieR', `https://vizier.cds.unistra.fr/viz-bin/VizieR-S?Gaia%20DR3%20${encodeURIComponent(caseObj.source_id)}`]);
    }
    return links.map(([lbl, href]) =>
      `<a class="ext-link" href="${href}" target="_blank" rel="noopener noreferrer">${lbl} ↗</a>`
    ).join('');
  }

  function renderCaseBadges(caseObj) {
    if (!el.caseBadges) return;
    // A star with a report tells its own checks among the measured numbers.
    el.caseChecksAcc.hidden = !!caseObj.isContext || !!caseObj.plain_en;
    if (el.caseChecksAcc.hidden) { el.caseBadges.replaceChildren(); return; }
    const chips = [];
    // The film shows the short badges. The panel in Explore spells them out.
    const rows = [
      [caseObj.statusBadge, el.caseClass.textContent],
      [oddity?.label || STAGE_LABELS[caseObj.stageType] || caseObj.stageLabel, '']
    ];
    const seen = new Set();
    const add = (txt, tone = '', tip = '') => {
      const key = String(txt || '').trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      rows.push([txt, tip]);
      const chip = made('span', 'c-badge' + (tone ? ' is-' + tone : ''), txt);
      chip.title = tip || txt;
      chips.push(chip);
    };
    const cb = COLOUR_BADGE_META[caseObj.colour_badge];
    if (cb) add(cb.label, cb.tone, cb.tip);
    const pv = (caseObj.pixel_verdict || '').toUpperCase();
    const topBadge = (caseObj.statusBadge || '').toUpperCase();
    if (pv === 'CLEAN' && topBadge !== 'PIXEL CLEAN') add('Pixel: CLEAN', 'green', 'Direct pixel-level inspection of the 3-panel light curve found no disqualifying artefact.');
    else if (pv === 'CAVEAT' && topBadge !== 'PIXEL CAVEAT') add('Pixel: CAVEAT', 'amber', 'Direct pixel-level inspection passed with caveat; inspect notes in Data view.');
    else if (pv === 'ARTEFACT' && topBadge !== 'ARTEFACT') add('Pixel: ARTEFACT', 'warn', 'Direct pixel-level inspection flagged this event as an instrumental artefact.');
    else if (!pv) add('Not pixel-audited', '', 'Not part of the 217-star direct pixel-audit sample.');

    if (caseObj.artefact_mechanism) add(ARTEFACT_MECH_LABELS[caseObj.artefact_mechanism] || caseObj.artefact_mechanism, 'warn');
    if (caseObj.is_benchmark_only) add('Benchmark only (not in 1,914)', 'blue');
    if (caseObj.lmc_smc_region) add(`${caseObj.lmc_smc_region} footprint`, 'blue', 'Extragalactic footprint from sky position and negative parallax.');
    el.caseBadges.replaceChildren(...chips);
    $('caseChecksHead').textContent = 'Checks: ' + plainLabel(caseObj.statusBadge || 'Candidate');
    el.caseChecks.replaceChildren(...rows.filter(([name]) => name).map(([name, tip]) =>
      made('div', '', made('dt', '', plainLabel(name)), ...tip ? [made('dd', '', tip)] : [])));
  }

  function renderEvidenceStrip(caseObj) {
    if (!el.caseEvidenceStrip) return;
    if (caseObj.plain_en) { el.caseEvidenceStrip.hidden = true; return; }
    const cons = caseObj.consensus || (caseObj.is_benchmark_only ? 'benchmark_only' : 'n/a');
    const consMap = {
      both_worth: ['Both: closer look', 'ok'],
      single_worth_neon: ['1 of 2 (Reader A)', 'warn'],
      single_worth_opus: ['1 of 2 (Reader B)', 'warn'],
      worth_vs_artefact: ['Split: worth vs artefact', 'warn'],
      both_unclear: ['Both: unclear', ''],
      ordinary_vs_unclear: ['Ordinary vs unclear', ''],
      both_ordinary: ['Both: ordinary', ''],
      artefact_vs_other: ['1 of 2: artefact', 'bad'],
      both_artefact: ['Both: artefact', 'bad'],
      benchmark_only: ['Benchmark only', '']
    };
    const [consTxt, consTone] = consMap[cons] || [cons.replace(/_/g, ' '), ''];
    const pv = (caseObj.pixel_verdict || '').toUpperCase();
    const pvTxt = pv || 'Not audited';
    const pvTone = pv === 'CLEAN' ? 'ok' : pv === 'CAVEAT' ? 'warn' : pv === 'ARTEFACT' ? 'bad' : '';
    const simN = caseObj.simbad_n ?? 0;
    const simTxt = simN > 0 ? `${simN} match${simN > 1 ? 'es' : ''}${caseObj.simbad_types ? ' (' + caseObj.simbad_types.split(';')[0] + ')' : ''}` : (caseObj.is_known_633 ? 'Matched Gaia/VSX' : 'No match (2026-12-16)');
    const ztfTxt = ZTF_STATUS_LABELS[caseObj.ztf_status] || (caseObj.hasZtfOverlay ? 'ZTF DR24 available' : (caseObj.ztf_n ? `ZTF: ${caseObj.ztf_n} pts` : 'Not in ZTF pilot'));
    const ztfTone = (caseObj.ztf_status === 'corroborated_dip' || caseObj.ztf_status === 'matched_dip' || caseObj.ztf_status === 'matched_dip_no_repeat' || caseObj.ztf_eb_badge) ? 'ok' : '';
    const cells = [
      ['2-Model Screen', consTxt, consTone],
      ['Pixel Audit', pvTxt, pvTone],
      ['SIMBAD / Match', simTxt, simN === 0 && !caseObj.is_known_633 ? 'ok' : ''],
      ['ZTF / Archive', ztfTxt, ztfTone]
    ];
    el.caseEvidenceStrip.innerHTML = cells.map(([k, v, t]) =>
      `<div class="ev-cell${t ? ' is-' + t : ''}"><b>${escHtml(k)}</b><span>${escHtml(v)}</span></div>`
    ).join('');
    el.caseEvidenceStrip.hidden = false;
  }

  function renderRepeatWindow(caseObj) {
    if (!el.caseRepeatBox) return;
    const rw = caseObj.repeat_window;
    if (!rw || caseObj.isContext) { el.caseRepeatBox.hidden = true; return; }
    const title = rw.status === 'ztf_solved' ? 'Predicted Eclipse Windows (ZTF Period)'
      : rw.status === 'ruled_out' ? 'Periodicity Check (Ruled Out)'
      : 'Possible Repeat Windows (Unconfirmed)';
    const parts = [`<h4>${escHtml(title)}</h4>`];
    if (Number.isFinite(rw.period_d)) parts.push(`<div><b>Period:</b> ${rw.period_d} d${Number.isFinite(rw.duration_d) ? ` · duration ~${rw.duration_d} d` : ''}</div>`);
    if (Array.isArray(rw.next_windows) && rw.next_windows.length) {
      parts.push('<div class="rw-dates">' + rw.next_windows.map(w => {
        const kindTag = w.kind ? `${String(w.kind).toUpperCase()} ` : '';
        const sig = Number.isFinite(w.sigma_d) ? ` ±${w.sigma_d} d` : '';
        const tag = w.conditional ? ' (cond.)' : w.approx ? ' (~)' : '';
        return `<span class="rw-pill">${escHtml(kindTag)}${escHtml(w.date)}${escHtml(sig)}${escHtml(tag)}</span>`;
      }).join('') + '</div>');
    }
    if (rw.note) parts.push(`<p style="margin:3px 0 0">${escHtml(rw.note)}</p>`);
    if (rw.alias_note) parts.push(`<p class="tiny-note" style="margin:3px 0 0">${escHtml(rw.alias_note)}</p>`);
    if (rw.uncertainty_note) parts.push(`<p class="tiny-note" style="margin:3px 0 0">${escHtml(rw.uncertainty_note)}</p>`);
    el.caseRepeatBox.innerHTML = parts.join('');
    el.caseRepeatBox.hidden = false;
  }

  function hideMorphDock() {
    if (el.morphDock) el.morphDock.hidden = true;
    if (el.morphDockBtns) el.morphDockBtns.innerHTML = '';
    document.body.classList.remove('has-morph-dock');
  }

  // Shows the words for a cause in the panel of the open star.
  let tellCause = null;
  function renderWhatCouldThisBe(caseObj, fromFilm = false) {
    tellCause = null;
    if (!el.caseHypAcc || !el.caseHypBtns || !el.caseHypCard) return;
    const models = Array.isArray(caseObj.competing_models) ? caseObj.competing_models : [];
    // The pictures come from the causes that the table of the study names. Each is explained in plain words; the report's own stand under Data.
    const told = !!caseObj.plain_en;
    const hide = !caseObj.hasCauses || caseObj.cause_kind === 'undecided' || isActiveNucleus(caseObj) || String(caseObj.stageType || '').startsWith('known-') || caseObj.isContext || !models.length;
    el.caseHypAcc.hidden = hide;
    el.caseHypAcc.open = false;
    el.caseHypCard.hidden = true;
    const headB = el.caseHypAcc.querySelector('.hyp-inline-head b');
    const headS = el.caseHypAcc.querySelector('.hyp-inline-head span');
    const physicalModels = models.filter(m => m.id && m.id !== 'artefact-epsl');
    const isArtefactOnly = !!(caseObj.is_artefact || caseObj.showcase_group === 'artefact_lesson' || caseObj.stageType === 'instrument-artefact') && physicalModels.length === 0;
    el.caseHypAcc.classList.toggle('is-art-diag', isArtefactOnly);
    const showDock = !hide && !fromFilm && !caseObj.is_artefact && physicalModels.length > 0 && !!el.morphDock && !!el.morphDockBtns;
    if (hide) {
      el.caseHypBtns.innerHTML = '';
      el.caseHypBtns.hidden = false;
      hideMorphDock();
      return;
    }
    if (isArtefactOnly) {
      const m = models[0] || {};
      if (headB) headB.textContent = 'Artefact diagnosis';
      if (headS) headS.textContent = 'Illustrative schematic · not a real change';
      el.caseHypBtns.innerHTML = '';
      el.caseHypBtns.hidden = true;
      hideMorphDock();
      el.caseHypCard.innerHTML = `
        <p class="hc-pro"><b>${told ? 'THE REPORT' : 'MECHANISM'} ·</b> ${escHtml(told ? 'This change comes from the measurement. Nothing had to happen at the star.' : m.pro_en || 'Matches an instrumental or crowding signature rather than an astrophysical dimming.')}</p>
        ${m.contra_en ? `<p class="hc-con"><b>NOTE ·</b> ${escHtml(m.contra_en)}</p>` : ''}
      `;
      el.caseHypCard.hidden = false;
      return;
    }
    if (headB) headB.textContent = '✦ What could this be?';
    if (headS) headS.textContent = 'Tap a theory to transform 3D view';
    el.caseHypBtns.hidden = false;
    const allBtns = [{ id: '', label: 'Observed', pro_en: '', contra_en: '' }, ...models.map(m => ({ ...m, label: causeName(caseObj, m.id) }))];
    el.caseHypBtns.innerHTML = '';
    if (el.morphDockBtns) el.morphDockBtns.innerHTML = '';

    const syncButtons = (selId) => {
      for (const b of el.caseHypBtns.querySelectorAll('.hyp-btn')) {
        b.classList.toggle('is-active', (b.dataset.model || '') === (selId || ''));
      }
      if (el.morphDockBtns) {
        const mdList = [...el.morphDockBtns.querySelectorAll('.md-btn')];
        mdList.forEach((b, idx) => {
          const isAct = (b.dataset.model || '') === (selId || '');
          b.classList.toggle('is-active', isAct);
          b.classList.toggle('is-primary-hint', !selId && idx === 1);
          b.setAttribute('aria-pressed', String(isAct));
        });
      }
      if (selId && el.morphDock) el.morphDock.classList.remove('is-invite');
    };

    tellCause = (m) => {
      if (m?.id) {
        let sizeCaveat = '';
        if (!told && (m.id === 'exoplanet-transit' || m.id === 'known-planet-candidate')) {
          const hp = estimateStarPhysics(caseObj);
          const dep = Math.abs(caseObj.markedDepth ?? caseObj.g_depth ?? 0);
          if (hp.sizeKnown && dep > 0) {
            const rpEst = Math.sqrt(dep / 1.2) * hp.rSun;
            if (rpEst > 0.2) {
              sizeCaveat = `<p class="hc-con"><b>SIZE NOTE ·</b> At ~${rpEst.toFixed(1)} R☉ the transiting body would be a low-mass star, not a planet, if the host radius is right.</p>`;
            }
          }
        }
        el.caseHypCard.innerHTML = told ? `
          ${pictureWords(m.id, caseObj.event_sign === 'brightening') ? `<p class="hc-pro"><b>THE IDEA ·</b> ${escHtml(pictureWords(m.id, caseObj.event_sign === 'brightening'))}</p>` : ''}
          ${m.contra_en ? `<p class="hc-con"><b>BUT ·</b> ${escHtml(m.contra_en)}</p>` : ''}
        ` : `
          <p class="hc-pro"><b>FOR ·</b> ${escHtml(m.pro_en || 'Matches part of the observed light curve.')}</p>
          <p class="hc-con"><b>AGAINST ·</b> ${escHtml(m.contra_en || 'Requires follow-up spectroscopy or photometry.')}</p>
          ${sizeCaveat}
        `;
        el.caseHypCard.hidden = !!told && !pictureWords(m.id, caseObj.event_sign === 'brightening') && !m.contra_en;
      } else {
        el.caseHypCard.hidden = true;
      }
    };

    const selectBtn = (m) => {
      if (m.id) userTriedMorph = true;
      activeModelOverride = m.id || null;
      syncButtons(activeModelOverride);
      if (m.id) setDrawerTab('story');
      tellCause(m);
      syncCaseClass();
      el.caseStageLabel.textContent = activeModelOverride
        ? `Illustrative hypothesis · ${causeName(caseObj, activeModelOverride)}`
        : (STAGE_LABELS[caseObj.stageType] || caseObj.stageLabel);
      updateOcculterOverlay(caseObj, false);
      callbacks.onSelectModelOverride?.(activeModelOverride);
    };

    for (let i = 0; i < allBtns.length; i++) {
      const m = allBtns[i];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hyp-btn' + (m.id === '' ? ' is-active' : '');
      b.dataset.model = m.id;
      b.textContent = m.id === '' ? 'Observed (default)' : m.label;
      b.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); selectBtn(m); });
      el.caseHypBtns.appendChild(b);

      if (showDock) {
        const mb = document.createElement('button');
        mb.type = 'button';
        mb.className = 'md-btn' + (m.id === '' ? ' is-obs is-active' : (i === 1 ? ' is-primary-hint' : ''));
        mb.dataset.model = m.id;
        mb.textContent = m.label;
        mb.setAttribute('aria-pressed', String(m.id === ''));
        mb.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); selectBtn(m); });
        el.morphDockBtns.appendChild(mb);
      }
    }

    if (showDock) {
      el.morphDock.hidden = false;
      el.morphDock.classList.toggle('is-invite', !userTriedMorph);
      document.body.classList.add('has-morph-dock');
    } else {
      hideMorphDock();
    }
  }

  function renderDataPane(caseObj, real) {
    if (!el.caseDiagGrid) return;
    const sid = String(caseObj.source_id || caseObj.id);
    if (el.caseDataId) el.caseDataId.textContent = caseObj.publicId || `Gaia DR4 ${sid}`;
    if (el.caseDataExtLinks) {
      const html = buildExtLinksHtml(caseObj, false);
      el.caseDataExtLinks.innerHTML = html;
      el.caseDataExtLinks.hidden = !html;
    }
    const fmt = (v, d = 2, suf = '') => Number.isFinite(v) ? `${v.toFixed(d)}${suf}` : 'n/a';
    const plxStr = Number.isFinite(caseObj.parallax)
      ? `${caseObj.parallax.toFixed(3)}${Number.isFinite(caseObj.parallax_error) ? ' ± ' + caseObj.parallax_error.toFixed(3) : ''} mas`
      : 'n/a';
    const pmStr = (Number.isFinite(caseObj.pmra) && Number.isFinite(caseObj.pmdec))
      ? `${caseObj.pmra.toFixed(2)}, ${caseObj.pmdec.toFixed(2)} mas/yr` : 'n/a';
    const nnStr = Number.isFinite(caseObj.nn_sep)
      ? `${caseObj.nn_sep.toFixed(2)}" (dG ${fmt(caseObj.nn_dg, 2)})` : 'n/a';
    let bl = 0, mp = 0, gt = 0, gtAll = 0;
    if (real?.flags) {
      for (let i = 0; i < real.flags.length; i++) {
        const fl = real.flags[i] | 0;
        if (fl & 16) gtAll++;
        if (fl & 1) {
          if (fl & 4) bl++;
          if (fl & 8) mp++;
          if (fl & 16) gt++;
        }
      }
    }
    const rows = [
      ['Distance', isActiveNucleus(caseObj)?'Unknown · direction only':caseObj.distLabel],
      ['Parallax (raw)', plxStr],
      [`RA / Dec (J${caseObj.ref_epoch || 2017.5})`, `${fmt(caseObj.ra_deg, 5)}°, ${(Number.isFinite(caseObj.dec_deg) && caseObj.dec_deg >= 0) ? '+' : ''}${fmt(caseObj.dec_deg, 5)}°`],
      ['Galactic (l, b)', `l ${fmt(caseObj.gal_l, 2)}°, b ${(Number.isFinite(caseObj.gal_b) && caseObj.gal_b >= 0) ? '+' : ''}${fmt(caseObj.gal_b, 2)}°`],
      ['Proper motion', pmStr],
      ['G / BP-RP (obs.)', `${fmt(caseObj.g_mag, 2)} / ${fmt(caseObj.bp_rp_seen ?? caseObj.bp_rp, 2)}`],
      ['M_G (obs.)', caseObj.distUncertain ? 'suppressed' : fmt(caseObj.abs_g, 2)],   // First catalogue only, see `kept`
      ...(() => {
        if (isActiveNucleus(caseObj)) return [['Possible source','Active galactic nucleus']];
        const p = estimateStarPhysics(caseObj);
        if (caseObj.heat_doubt) return [['Temperature', 'The report calls it a hot star. The temperature from the Gaia model does not fit that, dust can mislead it.']];
        if (!Number.isFinite(caseObj.bp_rp) && !p.modelled) return [];
        if (!Number.isFinite(p.teff)) return [['Colour estimate', p.sizeNote]];
        return [
          caseObj.plain_en ? ['Temperature', `~${p.teff.toLocaleString('en-GB')} K (from ${p.modelled ? 'a model' : 'its colour'}${caseObj.cause_kind === 'eclipsing' ? ', as if it were one star' : ''})`] : ['Apparent class', `${p.fullCategory} · ~${p.teff.toLocaleString('en-GB')} K`],
          ['Approx. radius', p.sizeKnown ? `${formatRadiusShort(p.rSun).replace('×', '')} R☉ (${p.modelled ? 'from a model' + (caseObj.cause_kind === 'eclipsing' ? ', as if it were one star' : '') : 'not dust-corr.'})` : p.modelled ? 'not in the model' : 'suppressed (uncertain dist.)']
        ];
      })(),
      ['RUWE / IPD multi', `${fmt(caseObj.ruwe, 2)} / ${fmt(caseObj.ipd_multi, 2)}`],
      ['CCD ratio / AL z', `${fmt(caseObj.ccd_ratio, 2)} / ${fmt(caseObj.al_off_z, 1)}`],
      ['Nearest nbr', nnStr],
      ['Epochs / marked', (() => {
        const nTot = caseObj.n_lc_epochs ?? real?.t_day?.length ?? 'n/a';
        let nMk = caseObj.n_marked;
        if (nMk == null && real?.flags) {
          nMk = 0;
          for (let i = 0; i < real.flags.length; i++) if (real.flags[i] & 1) nMk++;
        } else if (nMk == null && real?.marked) {
          nMk = 0;
          for (let i = 0; i < real.marked.length; i++) if (real.marked[i]) nMk++;
        }
        return `${nTot} / ${nMk ?? 'n/a'}`;
      })()],
      ['Scan ang (10° bins)', caseObj.n_ang_10deg ?? 'n/a'],
      ['In-dip bl/mp/gt', real?.flags ? `${bl} / ${mp} / ${gt}` : 'n/a'],
      ['Test 1A / class', `${caseObj.test1a_res || 'n/a'} · ${caseObj.candidate_class || ''}`],
      ['ZTF / ATLAS pts', `${caseObj.ztf_n ?? 0} / ${caseObj.atlas_n_good ?? 0}`],
      ['Pixel verdict', caseObj.pixel_verdict || 'Not audited']
    ];
    // Only what the table of the study holds. The other rows are checks of the first catalogue.
    const kept = caseObj.plain_en ? rows.filter(([k]) => /^(Distance|RA|Galactic|G \/ BP|Epochs|Temperature|Approx)/.test(k)) : rows;
    el.caseDiagGrid.innerHTML = kept.map(([k, v]) => `<div class="sg-item"><span class="sg-lbl">${escHtml(k)}</span><span class="sg-val">${escHtml(v)}</span></div>`).join('');
    if (el.caseDistNote) {
      el.caseDistNote.textContent = caseObj.distNote || '';
      el.caseDistNote.hidden = !caseObj.distNote;
    }
    if (el.caseGateNote) {
      const gm = caseObj.g_mag;
      if (!caseObj.plain_en && Number.isFinite(gm) && gm >= 9.5 && gm <= 13.6) {
        const gTxt = real?.flags ? ` Gated transits in this curve: ${gtAll}/${real.flags.length}.` : '';
        el.caseGateNote.textContent = `Bright-star note (G = ${gm.toFixed(2)}): TDI-gate transitions can affect G ~ 10 to 12 (among 9 tested bright stars: 5 showcase, 4 walkable; 5 with mixed gated/ungated baselines showed |step| <= 0.16%; 4 were constantly gated, not applicable). The separate Gaia 2D/1D window-class switch near G ~ 13 was not checked in stage 1.${gTxt}`;
        el.caseGateNote.hidden = false;
      } else {
        el.caseGateNote.hidden = true;
      }
    }
    if (el.caseTimeNote) el.caseTimeNote.hidden = !caseObj.hasZtfOverlay;
    if (el.casePixelNoteBox && el.casePixelNote) {
      el.casePixelNote.textContent = caseObj.pixel_note_en || '';
      el.casePixelNoteBox.hidden = !caseObj.pixel_note_en;
    }
    if (el.caseAiNotesBox && el.caseAiNotes) {
      const cards = [];
      if (caseObj.neon_note || caseObj.neon_verdict) {
        cards.push(`<div class="mv-card"><div class="mv-head"><span class="mv-name">Reader A (gemini-4-neon-xhigh)</span><span class="mv-tag">${escHtml((caseObj.neon_verdict || '').replace(/_/g, ' '))}</span></div><p class="mv-note">${escHtml(caseObj.neon_note || '')}</p></div>`);
      }
      if (caseObj.opus_note || caseObj.opus_verdict) {
        cards.push(`<div class="mv-card"><div class="mv-head"><span class="mv-name">Reader B (claude-opus-5-5-xhigh)</span><span class="mv-tag">${escHtml((caseObj.opus_verdict || '').replace(/_/g, ' '))}</span></div><p class="mv-note">${escHtml(caseObj.opus_note || '')}</p></div>`);
      }
      el.caseAiNotes.innerHTML = cards.join('');
      el.caseAiNotesBox.hidden = !cards.length;
    }
  }

  el.btnCopyIdData?.addEventListener('click', async () => {
    if (!currentCase?.source_id) return;
    try { await navigator.clipboard.writeText(currentCase.source_id); el.btnCopyIdData.textContent = 'Copied'; }
    catch { el.btnCopyIdData.textContent = currentCase.source_id.slice(-6); }
    setTimeout(() => { if (el.btnCopyIdData) el.btnCopyIdData.textContent = 'Copy ID'; }, 1400);
  });

  el.btnDownloadJson?.addEventListener('click', () => {
    if (!currentCase || currentCase.isContext) return;
    const c = currentCase;
    const sid = String(c.source_id || c.id);
    const real = resolveLc(c);
    const payload = {
      release: SITE.version,
      doi: SITE.doi,
      doi_url: SITE.doiUrl,
      concept_doi: SITE.conceptDoi,
      concept_doi_url: SITE.conceptDoiUrl,
      sha256sums: SITE.sha256sums,
      ...(c.plain_en ? { report: { reported_before: reportedBefore(c), less_certain: !!c.less_certain, finding: c.found_en, cause: c.cause_en, confidence: c.cause_confidence, second_cause: c.second_en, weakest_point: c.doubt_en, period_d: c.period_d, telescopes: c.telescopes, note: REPORT_NOTE } } : {}),
      pipeline_repo: SITE.pipelineRepo,
      licence: SITE.licence,
      source_id: sid,
      publicId: c.publicId,
      ref_epoch: c.ref_epoch || 2017.5,
      ra_deg: c.ra_deg, dec_deg: c.dec_deg,
      gal_l: c.gal_l, gal_b: c.gal_b,
      pmra: c.pmra, pmdec: c.pmdec,
      parallax: c.parallax, parallax_error: c.parallax_error,
      distance_label: c.distLabel, distance_uncertain: !!c.distUncertain,
      lmc_smc_region: c.lmc_smc_region || '',
      g_mag: c.g_mag, bp_rp: c.bp_rp_seen ?? c.bp_rp,
      ...(c.plain_en ? { gaia_model: { note: 'Corrected for dust. The model takes the point of light for one star.', bp_rp_corrected: c.heat_doubt ? null : c.bp_rp, temperature_k: c.temperature_k ?? null, radius_solar: c.distUncertain ? null : c.radius_solar ?? null, luminosity_solar: c.distUncertain ? null : c.luminosity_solar ?? null } }
        : { abs_g: c.distUncertain ? null : c.abs_g }),
      stage_type: c.stageType, colour_badge: c.colour_badge,
      showcase_group: c.showcase_group, ztf_eb_badge: !!c.ztf_eb_badge,
      artefact_mechanism: c.artefact_mechanism || '',
      consensus: c.consensus, pixel_verdict: c.pixel_verdict, pixel_note_en: c.pixel_note_en,
      lay_hook_en: c.lay_hook_en, falsification_en: c.falsification_en,
      post_cutoff_note_en: c.post_cutoff_note_en || '',
      repeat_window: c.repeat_window, competing_models: c.competing_models,
      diagnostics: { ruwe: c.ruwe, ipd_multi: c.ipd_multi, ccd_ratio: c.ccd_ratio, al_off_z: c.al_off_z, nn_sep: c.nn_sep, nn_dg: c.nn_dg, n_ang_10deg: c.n_ang_10deg, test1a_res: c.test1a_res, triage_flags: c.triage_flags, gaia_and_vsx_flags: c.gaia_and_vsx_flags },
      lightcurve_gaia_dr4: real ? {
        t_origin: 'BJD(TDB) - 2455197.5',
        t_day: real.t_day,
        flux_g: real.flux_g,
        flux_g_err: real.flux_g_err ?? null,
        flux_bp: real.flux_bp,
        flux_rp: real.flux_rp,
        marked: real.marked ?? null,
        fov: real.fov ?? null,
        scan_angle: real.scan_angle ?? null,
        flags: real.flags || real.marked,
        flag_bits: { 1: 'marked', 2: 'fov2', 4: 'blended', 8: 'multipeak', 16: 'gated' },
        g_err_med: real.g_err_med ?? null
      } : null,
      ztf_dr24: !c.plain_en && ztfOverlays?.[sid] ? { status: ztfOverlays[sid].status, period_d: ztfOverlays[sid].period_d, summary: ztfOverlays[sid].summary, n_raw: ztfOverlays[sid].n_raw } : null
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gaia-dr4-${sid}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  function updateLcCaption(caseObj, real) {
    if (!el.lcCaption) return;
    if (!real || !real.t_day?.length) {
      // The outline comes from the stage model, while the file loads and after it failed.
      el.lcCaption.textContent = 'Sketch only. ' + (curvesFailed?.() ? 'The Gaia measurements could not be loaded. Each visit to a star asks for them again.'
        : 'The Gaia measurements are still loading.');
      return;
    }
    const ratePrefix = caseRateNote ? `${caseRateNote} · ` : '';
    const hasZtf = !!(ztfOverlayOn && caseObj?.hasZtfOverlay);
    if (lcZoomed) {
      el.lcCaption.textContent = hasZtf
        ? `${ratePrefix}Zoomed event · Click Full for 2014-2025 + ZTF.`
        : `${ratePrefix}Zoomed event · Click Full for 5.5 yr.`;
      return;
    }
    const ztfTxt = !hasZtf ? '' : ztfOverlays?.[String(caseObj.source_id)] ? ' Green/coral = ZTF (to 2025).' : ' The ZTF measurements are not here yet.';
    el.lcCaption.textContent = real.isCompact
      ? `${ratePrefix}${real.t_day.length} Gaia visits; amber = flagged.${ztfTxt}`
      : `${ratePrefix}5.5 yr Gaia DR4 · Amber = flagged.${ztfTxt}`;
  }

  el.btnLcZtf?.addEventListener('click', async () => {
    if (!currentCase?.hasZtfOverlay) return;
    ztfOverlayOn = !ztfOverlayOn;
    // Ground follow-up is later than the Story interval. Show its dates
    // on explicit request, without moving the Gaia playback cursor.
    if (ztfOverlayOn && oddity && lcZoomed) setLcZoom(false);
    el.btnLcZtf.classList.toggle('is-on', ztfOverlayOn);
    el.btnLcZtf.setAttribute('aria-pressed', String(ztfOverlayOn));
    if (el.lcLegZtf) el.lcLegZtf.hidden = !ztfOverlayOn;
    callbacks.onUiSfx?.('filter');
    if (ztfOverlayOn && (!ztfOverlays || !ztfOverlays[String(currentCase.source_id)])) {
      await ensureZtfLightcurves?.();
    }
    if (currentCase) {
      updateLcCaption(currentCase, resolveLc(currentCase));
      drawLightCurve(currentCase, lastLcPhase, lastGetFluxAt);
    }
  });

  const NOT_IN_STUDY = ['In this Gaia study', 'No, shown for context'];
  const contextFacts = item => [
    ['Distance', item.distLabel],
    ['Mass (published)', item.massLabel || (item.placeLabel ? '' : 'n/a')],
    ['Position of', item.placeLabel],
    ['RA / Dec (ICRS)', Number.isFinite(item.ra_deg) ? `${item.ra_deg.toFixed(4)}°, ${item.dec_deg >= 0 ? '+' : ''}${Number(item.dec_deg).toFixed(4)}°` : 'All-sky comparator'],
    ['Galactic (l, b)', Number.isFinite(item.gal_l) ? `l ${item.gal_l.toFixed(2)}°, b ${item.gal_b >= 0 ? '+' : ''}${Number(item.gal_b).toFixed(2)}°` : 'Multiple objects'],
    ['Companion', item.companionLabel || (item.placeLabel ? '' : 'n/a')],
    NOT_IN_STUDY
  ];
  function showCaseFacts(rows) {
    el.caseStats.replaceChildren(...rows.filter(([, v]) => v).map(([k, v]) =>
      made('div', 'sg-item', made('span', 'sg-lbl', k), made('span', 'sg-val', v))));
  }
  function showCase(caseObj, { fromFilm = false } = {}) {
    hideNebulaCard();
    nearStar = false; // a new star opens from afar
    if(!uiRehearsal){
      if(fromFilm||caseObj.isContext||caseObj.id!==steppingTo)studySequence=null;
      steppingTo=null;
      if(!fromFilm&&!caseObj.isContext)starIndex.remember?.(caseObj.id);
    }
    currentCase = caseObj;
    setOddity(fromFilm && currentEdition === 'story' ? makeOddity(caseObj, resolveLc(caseObj)) : null);
    invalidateFilm();
    activeModelOverride = null;
    // Auto-enable ZTF overlay on stars with ground-based ZTF DR24 follow-up (e.g. ZTF-solved EBs show repeating dips immediately!)
    const autoZtf = !!caseObj.hasZtfOverlay && !caseObj.isContext && !fromFilm;
    ztfOverlayOn = autoZtf;
    if (el.btnLcZtf) {
      el.btnLcZtf.hidden = !caseObj.hasZtfOverlay || !!caseObj.isContext;
      el.btnLcZtf.classList.toggle('is-on', ztfOverlayOn);
      el.btnLcZtf.setAttribute('aria-pressed', String(ztfOverlayOn));
    }
    if (el.lcLegZtf) el.lcLegZtf.hidden = !ztfOverlayOn;
    if (autoZtf && (!ztfOverlays || !ztfOverlays[String(caseObj.source_id)])) {
      void ensureZtfLightcurves?.();
    }
    if (el.lcHoverTip) el.lcHoverTip.hidden = true;
    if (el.caseTechAcc) el.caseTechAcc.open = false;
    updateScaleRefBadge(caseObj, fromFilm);
    updateOcculterOverlay(caseObj, fromFilm);
    const navList=studySequence|| (visibleList.some(c=>c.id===caseObj.id)?visibleList:allStars);
    el.caseCounter.disabled=!studySequence;
    el.caseCounter.title=studySequence?'Return to these results':'';
    el.btnPrevCase.disabled=el.btnNextCase.disabled=!!studySequence&&navList.length<2;
    currentCaseIdx = navList.findIndex(c => c.id === caseObj.id);
    caseRateNote = '';
    const defaultZoom = !!oddity || !fromFilm && !caseObj.isContext && !caseObj.is_artefact && caseObj.stageType !== 'instrument-artefact';
    lcZoomed = defaultZoom;
    if (el.btnLcZoom) {
      el.btnLcZoom.classList.toggle('is-on', lcZoomed);
      el.btnLcZoom.textContent = lcZoomed ? 'Full' : 'Zoom';
    }
    el.caseDrawer.hidden = false;
    el.btnCloseCaseLabel.textContent = fromFilm ? 'Explore' : 'Free Flight';
    el.btnCloseCase.title = fromFilm ? 'Explore around this star' : 'Back to Free Flight (Esc)';
    if (!fromFilm) {
      lastModeState = { mode: 'case', inCase: true, fromFilm: false };
      syncModeButtons();
    }
    el.btnFlySolar.hidden = el.btnVisitAlphaCen.hidden = !caseObj.isHome || fromFilm;
    hrDiagram.setActive(caseObj.id);

    evidence.setCase(caseObj,fromFilm,filmSlot(caseObj));
    curveTools.setCase(fromFilm||uiRehearsal?null:caseObj,resolveLc(caseObj));
    judge.setCase(fromFilm||uiRehearsal||caseObj.plain_en?null:caseObj);
    const isCtx = !!caseObj.isContext;
    const pill = el.caseStatusPill;
    pill.classList.remove('is-art', 'is-exo', 'is-ctx', 'is-home');
    pill.hidden=!!caseObj.plain_en||!!caseObj.ztf_eb_badge&&!fromFilm;
    pill.textContent = caseObj.statusBadge || 'CANDIDATE';
    if (caseObj.isHome) pill.classList.add('is-home');
    else if (isCtx) pill.classList.add('is-ctx');
    else if (caseObj.is_artefact || caseObj.stageType === 'instrument-artefact' || caseObj.stageType === 'artefact-epsl') pill.classList.add('is-art');
    else if (caseObj.showcase_group === 'known_ref' || caseObj.is_known_633 || caseObj.ztf_eb_badge) pill.classList.add('is-exo');

    const isStar = !isCtx;
    el.caseDrawer.dataset.panel = isStar ? 'star' : caseObj.isAlphaCen ? 'alpha' : caseObj.isScaleGiants ? 'giants' : 'object';
    el.casePubId.textContent = isStar ? caseObj.publicId || caseObj.id || '' : caseObj.kicker || '';
    el.caseId.textContent = caseObj.publicId || caseObj.id;
    if (el.btnCopyId) {
      el.btnCopyId.hidden = !caseObj.source_id;
      el.btnCopyId.textContent = 'Copy ID';
    }
    el.caseClass.textContent = isActiveNucleus(caseObj)?'Possible active galactic nucleus':caseObj.classLabel || '';
    el.caseName.textContent = isStar ? caseObj.shortName : caseObj.publicId;
    el.caseMetric.parentElement.hidden = false;
    showFacts(el.caseFacts, null);
    el.caseStarFacts.hidden = el.caseStarNote.hidden = true;
    el.caseStageLabel.textContent = oddity?.label || STAGE_LABELS[caseObj.stageType] || caseObj.stageLabel || '';
    el.caseMetric.textContent = caseObj.headlineMetric;
    el.caseMetricUnit.textContent = oddity ? 'Deepest Gaia dip' : caseObj.headlineUnit;
    renderCaseBadges(caseObj);

    showExtLinks(caseObj, isCtx);

    if (el.caseLcBox) el.caseLcBox.hidden = isCtx;
    if (el.caseMetaBlock) el.caseMetaBlock.hidden = isCtx;
    if (el.caseTabs) el.caseTabs.hidden = isCtx || fromFilm;
    if (el.caseTechAcc) el.caseTechAcc.hidden = !isCtx;
    setDrawerTab('story');
    tellCause = null;
    el.caseActions.hidden = fromFilm || !(caseObj.isHome || caseObj.isAlphaCen);
    el.caseAboutAcc.hidden = true;
    for (const acc of [el.caseViewAcc, el.caseChecksAcc, el.acFocusWrap]) acc.open = false;
    el.caseDrawer.querySelector('.drawer-foot').hidden = !!caseObj.isScaleGiants;
    el.btnPrevCase.setAttribute('aria-label', caseObj.isAlphaCen ? 'Previous star or planet' : 'Previous Gaia star');
    el.btnNextCase.setAttribute('aria-label', caseObj.isAlphaCen ? 'Next star or planet' : 'Next Gaia star');
    activeAcMode = 'full';
    // With reduced motion the orbits stand still until the visitor starts them.
    setAlphaOrbitsPaused(!!callbacks.isMotionReduced?.());

    if (isCtx) {
      if (el.caseEvidenceStrip) el.caseEvidenceStrip.hidden = true;
      if (el.caseRepeatBox) el.caseRepeatBox.hidden = true;
      if (el.caseHypAcc) el.caseHypAcc.hidden = true;
      hideMorphDock();
      el.casePaneStory.hidden = true;
      const isHome = !!caseObj.isHome;
      if (isHome && el.caseExtLinks) { el.caseExtLinks.innerHTML = ''; el.caseExtLinks.hidden = true; }
      const stats = isHome
        ? [
            ['Distance', caseObj.distLabel],
            ['Galactic radius', caseObj.galRadiusLabel || '~26,500 ly (Orion Spur)'],
            ['Spectral type', caseObj.spectralLabel || 'G2V · ~5,772 K'],
            ['Mass', caseObj.massLabel || '1.00 M☉'],
            ['System', caseObj.companionLabel || '8 planets (Earth at 1 AU)'],
            NOT_IN_STUDY
          ]
        : contextFacts(caseObj);
      showCaseFacts(stats);
      if (el.caseTests) { el.caseTests.innerHTML = ''; el.caseTests.hidden = true; }
      if (el.caseTestsWrap) el.caseTestsWrap.hidden = true;
      if (el.btnReplayCase) el.btnReplayCase.hidden = true;
      storyWalk.show(null);
      if (el.caseModelsBlock) el.caseModelsBlock.hidden = true;
      el.caseIntro.textContent = caseObj.lead || caseObj.shortName;
      el.caseCaveat.textContent = caseObj.isScaleGiants ? `${caseObj.hypothesis} ${caseObj.caveat}` : caseObj.caveat;
      el.caseCounter.textContent = 'Gaia stars';
      showAbout('About ' + caseObj.publicId, [caseObj.summary, caseObj.hypothesis]);
      renderAlphaCenCard();
      if (caseObj.isScaleGiants) {
        activeGiantTier = 'all';
        syncGiantTier();
      }
      renderGiantsCard(caseObj.initialGiantId || 'stephenson2_18');
      updateCaseStarFilterVisibility(fromFilm);
      syncStarFilterUi();
      syncCaseClass();
      el.caseDrawer.querySelector('.drawer-scroll').scrollTop = 0;
      return;
    }

    renderAlphaCenCard();
    renderGiantsCard('');
    updateCaseStarFilterVisibility(fromFilm);
    syncStarFilterUi();
    syncCaseClass();
    const real = resolveLc(caseObj);
    const hasRealLc = !!(real && real.t_day?.length > 0);
    if (el.btnLcZoom) el.btnLcZoom.hidden = !hasRealLc;
    updateLcCaption(caseObj, real);
    el.btnRawPng.hidden = !availableFigs.has(caseObj.id);

    if (el.btnReplayCase) {
      el.btnReplayCase.hidden = !!fromFilm || !narration.caseCues?.[caseObj.id];
    }

    renderEvidenceStrip(caseObj);
    const facts = starFacts(caseObj), report = !!caseObj.plain_en;
    el.caseStarFacts.replaceChildren(...facts.flatMap(([name, words]) => [Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: words })]));
    el.caseStarFacts.hidden = !facts.length;
    el.caseStarNote.hidden = !report;
    el.caseStarNote.textContent = REPORT_NOTE;
    // What the study found: each number with the telescopes behind it. The technical sentences of the report wait under Data.
    const measured = report ? caseObj.measured || [] : [], line = (tag, text, small, href) => { const node = document.createElement(tag); node.textContent = text; if (small) { const note = document.createElement('small'); note.append(href ? Object.assign(document.createElement('a'), { href, textContent: small, target: '_blank', rel: 'noopener noreferrer' }) : small); node.append(note); } return node; };
    el.caseNumbers.replaceChildren(...measured.flatMap(([what, value, source]) => [line('dt', what, source, /^(10\.\d+|github\.com)\//.test(source) && (source[0] === '1' ? 'https://doi.org/' : 'https://') + source), line('dd', value)]));
    for (const words of el.caseNumbers.querySelectorAll('dd')) if (words.textContent.length > 45) words.className = words.previousSibling.className = 'is-text'; // a sentence takes the whole width
    el.caseFoundBlock.hidden = !measured.length;
    const deep = reportWords(caseObj);
    el.caseReport.replaceChildren(...deep.flatMap(([name, words]) => [line('dt', name), line('dd', words)]));
    el.caseReportBlock.hidden = !deep.length;
    if (el.caseSummaryHead) el.caseSummaryHead.textContent = caseObj.isShowcase ? 'Why it stands out' : report ? 'Worth knowing' : 'What Gaia measured';
    const storyText = isActiveNucleus(caseObj)?'The light may come from the active centre of a distant galaxy. The map shows a measured direction with an illustrative depth.':caseObj.find?.thirty_seconds || caseObj.why_en || caseObj.lay_hook_en || caseObj.summary || 'Open Data for the measurements and their limitations.';
    el.caseSummary.textContent = storyText;
    if (el.caseSummaryBlock) el.caseSummaryBlock.hidden = false;

    // The next step on a card is written for everybody. The one in the table is written for astronomers and stands under Data.
    const refuteText = report ? caseObj.isShowcase && caseObj.next_en || '' : caseObj.falsification_en || '';
    if (el.caseHypHead) el.caseHypHead.textContent = report ? 'What to look for next' : 'What would refute this?';
    el.caseHypothesis.textContent = refuteText;
    if (el.caseHypBlock) el.caseHypBlock.hidden = !refuteText;

    renderRepeatWindow(caseObj);
    renderWhatCouldThisBe(caseObj, fromFilm);
    renderDataPane(caseObj, real);

    const isAllFallback = navList === allStars && visibleList.length > 0 && visibleList.length < allStars.length;
    const onWalk = storyWalk.show(fromFilm || caseObj.isContext ? null : caseObj, ownList());
    el.caseCounter.textContent = onWalk ?? (currentCaseIdx >= 0
      ? `${studySequence?'Results · ':''}${(currentCaseIdx + 1).toLocaleString('en-GB')} / ${navList.length.toLocaleString('en-US')}${isAllFallback ? ' (all)' : ''}`
      : 'Outside filter');
    el.caseDrawer.querySelector('.drawer-scroll').scrollTop = 0;

    for (const r of el.caseList.querySelectorAll('.case-row')) {
      r.classList.toggle('is-active', r.dataset.id === caseObj.id);
    }
  }

  /** A search or a filter of the visitor decides what Prev and Next lead to. Without one they follow the star stories. */
  const ownList = () => !!studySequence || visibleList.length < allStars.length && visibleList.some(c => c.id === currentCase?.id);

  function hideCase() {
    keepFocus();
    storyWalk.show(null);
    nearStar = false;
    tellCause = null;
    if (oddity) setOddity(null);
    curveTools.setCase(null,null);
    judge.setCase(null);
    if(el.caseDrawer.classList.contains('shows-curve'))setFilmCurve(false);
    currentCase = null;
    activeModelOverride = null;
    el.caseDrawer.hidden = true;
    const srb = document.getElementById('scaleRefBadge');
    if (srb) srb.hidden = true;
    if (el.occulterBadge) el.occulterBadge.hidden = true;
    if (el.hypOverrideBanner) el.hypOverrideBanner.hidden = true;
    hideMorphDock();
    hrDiagram?.setActive?.(null);
    for (const r of el.caseList.querySelectorAll('.case-row')) r.classList.remove('is-active');
  }

  let freeLabelsVisible = true;
  const starIndex=createStarIndex(allStars,narration,{
    lightcurves,getLightcurve,getStarView:callbacks.getStarView,
    inspect:(id,sequence)=>{
      studySequence=sequence?.length&&sequence.some(s=>s.id===id)?sequence:null;
      steppingTo=id;
      if(!freeLabelsVisible)el.btnFreeLabels.click();
      callbacks.onWarpToCase(id);
    },
    locate:id=>{
      if(!freeLabelsVisible)el.btnFreeLabels.click();
      callbacks.onFreeStop('find:'+id);
    },
    byCause:()=>openStars()
  });
  const _activeSolarSet = new Set();
  const _placedSolar = [];
  const _activeEarthSet = new Set();
  syncMissionTray();
  let starsOpen = false;

  // The gold stars tell their story. A few carry their title in the free flight, and one walk leads through all of them.
  const storyNames = createStoryNames($('storyNames'), { away: () => $('view').focus({ preventScroll: true }), visit: id => { callbacks.onUiSfx?.('filter'); callbacks.onWarpToCase(id); } });
  const storyWalk = createStoryWalk({ stories, storage: safeStorage(), visit: (id, near) => { if (!freeLabelsVisible) el.btnFreeLabels.click(); callbacks.onWarpToCase(id, near); },
    listen: id => callbacks.onReplayCaseVoice?.(id), speaking: () => !!callbacks.starTells?.(), sfx: () => callbacks.onUiSfx?.('filter') });
  function nameStories(told, { room }) {
    // While the picture stands alone nobody sees a name, and a title that is not drawn has no size.
    if (!told.length || document.body.matches('.hud-hidden, .cinema-view, .has-gate')) { storyNames.hide(); return; }
    const { top, bottom, taken } = room(), width = window.innerWidth;
    storyNames.update(told, { area: [8, top, width - 8, bottom], taken, compact: width < 620 || window.innerHeight < 480 }, performance.now() / 1000);
  }

  function updatePins(projected, sunProj, { visible = false, contextPins = [], mapDist = 1.8, nearSun = false, studyOnly = false, discovering = false, told = [] } = {}) {
    if (visible && freeLabelsVisible) {
      markers.cosmos(projected, sunProj, contextPins, mapDist, nearSun, studyOnly, discovering, { chosen: activeLayerFilter !== 'all', told });
      nameStories(told, markers);
      return;
    }
    markers.hide('cosmic');
    storyNames.hide();
  }

  // Projected 3D Solar System planet & moon callout pins (clickable smooth glide in Free Flight)
  const solarPinNodes = new Map();
  function updateSolarPins(labels, { visible = false, force = false } = {}) {
    if (!el.solarPins) return;
    if (!force && visible && freeLabelsVisible && labels?.length) {
      el.solarPins.style.display = 'none';
      markers.solar(labels);
      return;
    }
    markers.hide('solar');
    const show = force && visible && labels?.length;
    el.solarPins.style.display = show ? 'block' : 'none';
    if (!show) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    // Priority: sun -> planets -> comets/Ceres -> missions -> moons (nearest first)
    const prio = (k) => k === 'sun' ? 0 : k === 'planet' ? 1 : k === 'comet' ? 2 : k === 'mission' ? 3 : 4;
    const sorted = [...labels].sort((a, b) => prio(a.kind) - prio(b.kind) || a.dist - b.dist);
    const placed = _placedSolar;
    placed.length = 0;
    const active = _activeSolarSet;
    active.clear();
    const avoidRects = [];
    for (const card of [el.solarCard, visitCard]) if (card && !card.hidden) avoidRects.push(card.getBoundingClientRect());
    if (el.caseDrawer && !el.caseDrawer.hidden) avoidRects.push(el.caseDrawer.getBoundingClientRect());
    if (!el.giantsRuler.hidden && el.giantsRuler.classList.contains('is-tight')) {
      // A long credit takes two lines. The labels then move up by one step.
      const { left, right, top, bottom } = el.giantsRuler.getBoundingClientRect();
      avoidRects.push({ left, right, top: top + 12, bottom });
    }
    const bar = document.getElementById('centreView')?.getBoundingClientRect();
    if (bar?.width) avoidRects.push(bar);
    const line = document.getElementById('proofLine')?.getBoundingClientRect();
    if (line?.width) avoidRects.push(line);
    const hitsAvoid = (x, y, w) => avoidRects.some(r => x + w > r.left - 8 && x < r.right + 8 && y + 18 > r.top - 8 && y < r.bottom + 8);
    // Keep labels clear of the real Free-Flight dock height (1-3 rows, tutorial) instead of a fixed guess
    const fbRect = bottomEdge();
    const maxY = fbRect && fbRect.height > 0 ? Math.min(vh - 24, fbRect.top - 16) : vh - 108;
    const fitsAt = (x, y, w) => {
      if (x < 14 || x + w > vw - 14 || y < 58 || y > maxY) return false;
      if (hitsAvoid(x, y, w)) return false;
      for (const q of placed) {
        const minDx = (x >= q.x ? q.w : w) + 6;
        if (Math.abs(x - q.x) < minDx && Math.abs(y - q.y) < 17) return false;
      }
      return true;
    };
    for (const lb of sorted) {
      if (!Number.isFinite(lb.x) || !Number.isFinite(lb.y)) continue;
      const subLen = lb.kind === 'moon' && !lb.missing ? 0 : (lb.sub?.length || 0);
      const estW = Math.ceil(lb.name.length * 7.6 + (subLen ? subLen * 6.5 + 12 : 0) + 34);
      if (lb.y < 58 || lb.y > maxY) continue;
      const flippedX = lb.x - estW - 10;
      let px = lb.x, py = lb.y, ok = false;
      const canNudge = lb.kind === 'planet' || lb.kind === 'comet';
      const candidates = canNudge
        ? [[lb.x, lb.y], [flippedX, lb.y], [lb.x, lb.y + 20], [flippedX, lb.y + 20], [lb.x, lb.y - 20], [flippedX, lb.y - 20]]
        : [[lb.x, lb.y], [flippedX, lb.y]];
      // A phone stacks the guide labels where the line stands. They go on above it.
      if (canNudge && line?.width && vw <= 640) for (let row = 1; row < 7; row++) candidates.push([lb.x, line.top - 8 - row * 22]);
      for (const [cx, cy] of candidates) {
        if (fitsAt(cx, cy, estW)) { px = cx; py = cy; ok = true; break; }
      }
      if (!ok) continue;
      let node = solarPinNodes.get(lb.id);
      const pinCls = 'star-pin ' + (lb.kind === 'sun' ? 'is-sun' : lb.kind === 'comet' ? 'is-comet' : lb.kind === 'moon' ? 'is-moon' : lb.kind === 'mission' ? 'is-mission' : 'is-planet') + (lb.missing ? ' is-missing' : '');
      const pinSig = `${lb.kind}|${lb.name}|${lb.sub || ''}|${lb.missing || ''}`;
      if (!node) {
        // A label without a destination is plain text, so the keyboard skips it.
        node = document.createElement(lb.stopKey ? 'button' : 'span');
        if (lb.stopKey) {
          node.type = 'button';
          node.addEventListener('click', ev => {
            ev.stopPropagation();
            callbacks.onUiSfx?.('filter');
            callbacks.onFreeStop(node.dataset.stopKey);
          });
        }
        el.solarPins.appendChild(node);
        solarPinNodes.set(lb.id, node);
      }
      if (node.dataset.pinSig !== pinSig) {
        node.dataset.pinSig = pinSig;
        node.className = lb.stopKey ? pinCls : `${pinCls} is-label-only`;
        node.innerHTML = `${lb.name} <span>${lb.sub || ''}</span>`;
        node.title = lb.stopKey
          ? (lb.kind === 'moon' && !lb.missing ? `Fly to ${lb.name} (moon of ${lb.sub})` : `Fly to ${lb.name} (${lb.sub || ''})`)
          : `${lb.name}${lb.sub ? ' - ' + lb.sub : ''}`;
      }
      if (lb.stopKey) node.dataset.stopKey = lb.stopKey;
      node.style.display = 'inline-flex';
      node.style.left = `${px.toFixed(1)}px`;
      node.style.top = `${py.toFixed(1)}px`;
      placed.push({ x: px, y: py, w: estW });
      active.add(lb.id);
    }
    for (const [id, node] of solarPinNodes.entries()) {
      if (!active.has(id)) node.style.display = 'none';
    }
  }

  // Projected 3D ESA Member State ISO-2 micro-badges with crisp leader lines & deterministic de-overlap.
  function updateEarthPins(pins, fade = 0, { hasCard = false } = {}) {
    if (!el.earthPins) return;
    if (!pins || !pins.length || fade <= 0.02) {
      el.earthPins.style.display = 'none';
      return;
    }
    el.earthPins.style.display = 'block';
    const w = window.innerWidth;
    const h = window.innerHeight;
    const minX = 24;
    const maxX = hasCard ? Math.max(260, w - 388) : (w - 30);
    const minY = 66;
    const maxY = h - 134;

    if (!earthLeaderSvg) {
      earthLeaderSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      earthLeaderSvg.setAttribute('class', 'earth-leaders');
      earthLeaderSvg.setAttribute('aria-hidden', 'true');
      el.earthPins.appendChild(earthLeaderSvg);
    }

    // Filter visible front-hemisphere pins inside safe frame.
    const items = [];
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i];
      if (p.x < minX - 18 || p.x > maxX + 18 || p.y < minY - 12 || p.y > maxY + 12) continue;
      // Gentle default offset slightly above the beacon dot.
      items.push({ p, lx: p.x, ly: p.y - 11 });
    }

    // Deterministic spring-repulsion passes so dense Central Europe / Benelux labels never collide.
    const minDx = 24.5;
    const minDy = 14.5;
    for (let iter = 0; iter < 10; iter++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          const dx = b.lx - a.lx;
          const dy = b.ly - a.ly;
          const ox = minDx - Math.abs(dx);
          const oy = minDy - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            if (ox < oy) {
              const s = (dx === 0 ? (i % 2 === 0 ? -1 : 1) : Math.sign(dx)) * ox * 0.54;
              a.lx -= s;
              b.lx += s;
            } else {
              const s = (dy === 0 ? (i % 2 === 0 ? -1 : 1) : Math.sign(dy)) * oy * 0.54;
              a.ly -= s;
              b.ly += s;
            }
          }
        }
      }
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        it.lx += (it.p.x - it.lx) * 0.08;
        it.ly += ((it.p.y - 11) - it.ly) * 0.08;
        it.lx = Math.max(minX, Math.min(maxX, it.lx));
        it.ly = Math.max(minY, Math.min(maxY, it.ly));
      }
    }

    const active = _activeEarthSet;
    active.clear();
    for (let i = 0; i < items.length; i++) {
      const { p, lx, ly } = items[i];
      active.add(p.code);
      let node = earthPinNodes.get(p.code);
      if (!node) {
        node = document.createElement('div');
        node.className = 'earth-pin' + (p.hub ? ' is-hub' : '') + (p.joined ? ' is-new' : '');
        node.textContent = p.code;
        node.title = p.joined ? `${p.name} (joined ${p.joined})` : p.name;
        node.style.left = '0px';
        node.style.top = '0px';
        node.style.willChange = 'transform, opacity';
        el.earthPins.appendChild(node);
        earthPinNodes.set(p.code, node);

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('class', p.hub ? 'earth-leader is-hub' : 'earth-leader');
        earthLeaderSvg.appendChild(line);
        earthLeaderLines.set(p.code, line);

        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('r', p.hub ? '2.4' : '1.9');
        dot.setAttribute('class', p.hub ? 'earth-dot is-hub' : 'earth-dot');
        earthLeaderSvg.appendChild(dot);
        earthLeaderDots.set(p.code, dot);
      }
      const op = (fade * p.alpha).toFixed(3);
      node.style.display = 'inline-flex';
      node.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0) translate(-50%, -50%)`;
      node.style.opacity = op;

      const line = earthLeaderLines.get(p.code);
      const dist = Math.hypot(lx - p.x, ly - p.y);
      if (dist > 7.5) {
        line.style.display = '';
        line.setAttribute('x1', p.x.toFixed(1));
        line.setAttribute('y1', p.y.toFixed(1));
        line.setAttribute('x2', lx.toFixed(1));
        line.setAttribute('y2', ly.toFixed(1));
        line.style.opacity = op;
      } else {
        line.style.display = 'none';
      }
      const dot = earthLeaderDots.get(p.code);
      dot.style.display = '';
      dot.setAttribute('cx', p.x.toFixed(1));
      dot.setAttribute('cy', p.y.toFixed(1));
      dot.style.opacity = op;
    }

    for (const [code, node] of earthPinNodes.entries()) {
      if (!active.has(code)) {
        node.style.display = 'none';
        earthLeaderLines.get(code).style.display = 'none';
        earthLeaderDots.get(code).style.display = 'none';
      }
    }
  }

  // Event wiring
  el.btnPlay.addEventListener('click', () => callbacks.onTogglePlay());
  el.btnRestart.addEventListener('click', () => callbacks.onSeek(0, true));
  const cancelSeek = storyRail.cancel;
  const rates = [1, 1.5, 2];
  let rateIdx = 0;
  el.btnRate.addEventListener('click', () => {
    rateIdx = (rateIdx + 1) % rates.length;
    el.btnRate.textContent = `${rates[rateIdx]}×`;
    callbacks.onRate(rates[rateIdx]);
  });

  let currentEdition = 'story';
  let lastModeState = { mode: 'film', inCase: false, fromFilm: false };
  const syncModeButtons = () => {
    const { mode, inCase, fromFilm } = lastModeState;
    const isFilmActive = mode === 'film' || (inCase && fromFilm);
    const onStory = isFilmActive && currentEdition === 'story';
    const onDeep = isFilmActive && currentEdition === 'deep';
    const onFree = mode === 'free' || (inCase && !fromFilm);
    el.modeFilm?.classList.toggle('is-active', onStory);
    el.modeFilm?.setAttribute('aria-pressed', String(onStory));
    el.modeDeep?.classList.toggle('is-active', onDeep);
    el.modeDeep?.setAttribute('aria-pressed', String(onDeep));
    el.modeFree?.classList.toggle('is-active', onFree);
    el.modeFree?.setAttribute('aria-pressed', String(onFree));
  };
  // Deep Dive entry points ship hidden in index.html and only appear when the feature is on.
  if (FEATURES.deepDive && el.modeDeep) el.modeDeep.hidden = false;
  const selectFilmEdition = (ed) => {
    const next = ed === 'deep' && FEATURES.deepDive ? 'deep' : 'story';
    callbacks.onUiSfx?.('filter');
    if (next !== currentEdition) {
      applyEditionUi(next);
      callbacks.onSetEdition?.(next);
    }
    if (lastModeState.mode !== 'film' || (lastModeState.inCase && !lastModeState.fromFilm)) {
      callbacks.onSetMode('film');
    } else {
      syncModeButtons();
    }
  };
  el.modeFilm.addEventListener('click', () => selectFilmEdition('story'));
  el.modeDeep?.addEventListener('click', () => selectFilmEdition('deep'));
  el.modeFree.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); callbacks.onSetMode('free'); });

  const btnGateCc = $('btnGateCc');
  const setCaptionsEnabled = (flag) => {
    const on = !!flag;
    document.body.classList.toggle('cc-off', !on);
    if(currentCase)invalidateFilm();
    if (el.btnCc) {
      el.btnCc.classList.toggle('is-on', on);
      el.btnCc.setAttribute('aria-pressed', String(on));
    }
    if (btnGateCc) {
      btnGateCc.classList.toggle('is-on', on);
      btnGateCc.setAttribute('aria-pressed', String(on));
      const sp = btnGateCc.querySelector('span:last-child');
      if (sp) sp.textContent = on ? 'Captions: On' : 'Captions: Off';
    }
  };
  setCaptionsEnabled(!document.body.classList.contains('cc-off'));
  const toggleCaptions = () => setCaptionsEnabled(document.body.classList.contains('cc-off'));
  el.btnCc.addEventListener('click', toggleCaptions);
  btnGateCc?.addEventListener('click', toggleCaptions);

  // Cinema-style progressive caption chunker (strictly 1-2 short lines, <= ~76 chars each, cached per text)
  const captionCache = new Map();
  function getCaptionChunks(rawText, maxChars = 76) {
    const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return null;
    const key = `${maxChars}|${clean}`;
    const hit = captionCache.get(key);
    if (hit) return hit;
    const breakPiece = (str) => {
      const s = str.trim();
      if (!s || s.length <= maxChars) return s ? [s] : [];
      // Prefer comma / colon / semicolon near the middle
      const clauses = s.split(/(?<=[,;:])\s+/);
      if (clauses.length > 1) {
        const out = [];
        let cur = '';
        for (const cl of clauses) {
          if (!cur) cur = cl;
          else if (cur.length + 1 + cl.length <= maxChars) cur += ' ' + cl;
          else { out.push(...breakPiece(cur)); cur = cl; }
        }
        if (cur) out.push(...breakPiece(cur));
        if (out.length > 1) return out;
      }
      // Fallback: balanced split at space
      const mid = Math.floor(s.length / 2);
      let split = -1, best = Infinity;
      for (let i = 1; i < s.length - 1; i++) {
        if (s[i] !== ' ') continue;
        const left = i, right = s.length - i - 1;
        if (left > maxChars + 8 && right > maxChars + 8) continue;
        const d = Math.abs(i - mid);
        if (d < best) { best = d; split = i; }
      }
      if (split > 0) return [...breakPiece(s.slice(0, split)), ...breakPiece(s.slice(split + 1))];
      return [s];
    };
    const sentences = clean.split(/(?<=[.!?])\s+/);
    const raw = [];
    for (const sen of sentences) raw.push(...breakPiece(sen));
    // Merge tiny trailing/short orphans when they fit comfortably inside ~1-2 lines
    const chunks = [];
    for (const p of raw) {
      if (chunks.length && (p.length < 24 || chunks[chunks.length - 1].length < 22) && chunks[chunks.length - 1].length + 1 + p.length <= maxChars + 12) {
        chunks[chunks.length - 1] += ' ' + p;
      } else {
        chunks.push(p);
      }
    }
    const weights = chunks.map(c => Math.max(10, c.length + (/[.!?]$/.test(c) ? 8 : 3)));
    const total = weights.reduce((a, b) => a + b, 0);
    let acc = 0;
    const stops = weights.map(w => { acc += w / total; return acc; });
    const entry = { chunks, stops };
    if (captionCache.size > 160) captionCache.clear();
    captionCache.set(key, entry);
    return entry;
  }
  let lastRenderedSub = '';
  let lastWordsTimer;
  const endLastWords = () => { clearTimeout(lastWordsTimer); document.body.classList.remove('film-ends'); };
  function showCaptionSlice(fullText, progress = 0) {
    if (!fullText) {
      if (lastRenderedSub) { lastRenderedSub = ''; el.subtitleText.textContent = ''; }
      el.subtitleWrap.classList.remove('is-visible');
      return;
    }
    const entry = getCaptionChunks(fullText, 76);
    if (!entry) { el.subtitleWrap.classList.remove('is-visible'); return; }
    const p = Math.max(0, Math.min(0.9999, Number.isFinite(progress) ? progress : 0));
    let idx = entry.chunks.length - 1;
    for (let i = 0; i < entry.stops.length; i++) {
      if (p < entry.stops[i]) { idx = i; break; }
    }
    const slice = entry.chunks[idx];
    if (slice !== lastRenderedSub) {
      lastRenderedSub = slice;
      el.subtitleText.textContent = slice;
    }
    el.subtitleWrap.classList.add('is-visible');
  }

  // Compact Audio Mixer Popover (Voice / Music / Effects + Master switch)
  const audioPopover = $('audioPopover');
  const apMaster = $('apMaster');
  const apVoiceMute = $('apVoiceMute'), apVoiceVol = $('apVoiceVol'), apVoiceVal = $('apVoiceVal');
  const apMusicMute = $('apMusicMute'), apMusicVol = $('apMusicVol'), apMusicVal = $('apMusicVal');
  const apSfxMute = $('apSfxMute'), apSfxVol = $('apSfxVol'), apSfxVal = $('apSfxVal');
  const apStemLabel = $('apStemLabel');

  const syncAudioUi = (mix) => {
    if (!mix) return;
    const on = !!mix.enabled;
    if (!on || mix.voiceEnabled === false) storyWalk.mute();
    el.btnSound.setAttribute('aria-pressed', String(on));
    el.btnSound.classList.toggle('is-on', on);
    if (apMaster) apMaster.checked = on;
    if (audioPopover) audioPopover.classList.toggle('is-muted', !on);
    const vp = Math.round((mix.voice ?? 0.84) * 100);
    const mp = Math.round((mix.music ?? 0.90) * 100);
    const sp = Math.round((mix.sfx ?? 0.65) * 100);
    if (apVoiceVol) apVoiceVol.value = String(vp);
    if (apVoiceVal) apVoiceVal.textContent = `${vp}%`;
    if (apVoiceMute) { apVoiceMute.classList.toggle('is-on', mix.voiceEnabled !== false); apVoiceMute.setAttribute('aria-pressed', String(mix.voiceEnabled !== false)); }
    if (apMusicVol) apMusicVol.value = String(mp);
    if (apMusicVal) apMusicVal.textContent = `${mp}%`;
    if (apMusicMute) { apMusicMute.classList.toggle('is-on', mix.musicEnabled !== false); apMusicMute.setAttribute('aria-pressed', String(mix.musicEnabled !== false)); }
    if (apSfxVol) apSfxVol.value = String(sp);
    if (apSfxVal) apSfxVal.textContent = `${sp}%`;
    if (apSfxMute) { apSfxMute.classList.toggle('is-on', mix.sfxEnabled !== false); apSfxMute.setAttribute('aria-pressed', String(mix.sfxEnabled !== false)); }
    if (apStemLabel) {
      apStemLabel.textContent = on ? 'Settings saved automatically' : 'Sound muted · Press M to listen';
    }
  };
  const setAudioPopover = (open) => {
    if (!audioPopover) return;
    audioPopover.hidden = !open;
    el.btnSound.setAttribute('aria-expanded', String(!!open));
    if (open) syncAudioUi(callbacks.onGetAudioMix?.());
  };
  el.btnSound.addEventListener('click', ev => {
    ev.stopPropagation();
    if (guide.practice.active) void setMasterSound(!apMaster.checked);
    else setAudioPopover(audioPopover?.hidden);
  });
  audioPopover?.addEventListener('click', ev => ev.stopPropagation());
  document.addEventListener('click', () => { if (audioPopover && !audioPopover.hidden) setAudioPopover(false); });
  const setMasterSound = async enabled => {
    const on = await callbacks.onSetSound?.(enabled);
    syncAudioUi({ ...(callbacks.onGetAudioMix?.() || {}), enabled: !!on });
  };
  apMaster?.addEventListener('change', () => setMasterSound(apMaster.checked));
  const pushMix = (patch) => {
    const next = callbacks.onSetAudioMix?.(patch);
    syncAudioUi(next);
  };
  apVoiceVol?.addEventListener('input', () => pushMix({ voice: Number(apVoiceVol.value) / 100 }));
  apMusicVol?.addEventListener('input', () => pushMix({ music: Number(apMusicVol.value) / 100 }));
  apSfxVol?.addEventListener('input', () => pushMix({ sfx: Number(apSfxVol.value) / 100 }));
  apVoiceMute?.addEventListener('click', () => pushMix({ voiceEnabled: !(callbacks.onGetAudioMix?.()?.voiceEnabled !== false) }));
  apMusicMute?.addEventListener('click', () => pushMix({ musicEnabled: !(callbacks.onGetAudioMix?.()?.musicEnabled !== false) }));
  apSfxMute?.addEventListener('click', () => pushMix({ sfxEnabled: !(callbacks.onGetAudioMix?.()?.sfxEnabled !== false) }));

  // Keep the chapter lead and clock in sync with the top mode switcher.
  const applyEditionUi = (ed) => {
    currentEdition = ed === 'deep' && FEATURES.deepDive ? 'deep' : 'story';
    syncModeButtons();
    const activeAct = narration.acts.find(a => a.id === activeActId);
    if (activeAct && el.chapterLead) {
      el.chapterLead.textContent = (currentEdition === 'story' && activeAct.leadStory) ? activeAct.leadStory : activeAct.lead;
    }
    storyRail.edition(currentEdition);
  };

  // Rehearse the menu only behind the loader. Once shown it belongs to the visitor.
  let gatePresented = false;
  const startGate = $('startGate');
  const app = $('app');
  const closeStartGate = () => {
    gatePresented = true;
    guide.activate('', false);
    if (startGate) { startGate.classList.remove('is-visible'); startGate.hidden = true; }
    callbacks.onGateClosed?.();
    app.removeAttribute('inert');
    document.body.classList.remove('has-gate');
  };
  const gatePrepWrap = $('gatePrepWrap');
  const gatePrepFill = $('gatePrepFill');
  const gatePrep = $('gatePrep');
  // One bar on the start screen for the whole wait: building the engine fills its first part, preparing the
  // scenes of the film the rest.
  const BUILD_SHARE = .45;
  let lastPrep = null, filmPreparing = false;
  function showStartPrep(pct, msg) {
    if (!gatePrep) return;
    lastPrep = [pct, msg];
    const v = Math.max(0, Math.min(100, Math.round(pct)));
    if (gatePrepWrap) {
      gatePrepWrap.hidden = false;
      gatePrepWrap.classList.toggle('is-ready', v >= 100);
    }
    if (gatePrepFill) gatePrepFill.style.width = `${v}%`;
    setText(gatePrep, v >= 100 ? 'Ready' : `${msg || 'Preparing scenes...'} ${v}%`);
  }
  let gateSoundOn = true;
  const btnGateSound = $('btnGateSound');
  const syncGateSoundBtn = () => {
    if (!btnGateSound) return;
    btnGateSound.classList.toggle('is-on', gateSoundOn);
    btnGateSound.setAttribute('aria-pressed', String(gateSoundOn));
    const sp = btnGateSound.querySelector('span:last-child');
    if (sp) sp.textContent = gateSoundOn ? 'Sound: On' : 'Sound: Off';
  };
  btnGateSound?.addEventListener('click', () => {
    gateSoundOn = !gateSoundOn;
    syncGateSoundBtn();
    callbacks.onGateSound?.(gateSoundOn);
  });
  const gateMeta = startGate?.querySelector('.gate-meta');
  const subtitle = gateMeta?.textContent;
  const gateIdle = () => !!startGate && !startGate.hidden && startGate.getAttribute('aria-busy') !== 'true';
  // Keeps the start screen up while the choice is carried out, with its progress bar when there is a wait.
  const holdGate = async (holding, choice, job) => {
    const controls = startGate.querySelectorAll('button:enabled');
    startGate.setAttribute('aria-busy', 'true');
    for (const button of controls) button.disabled = true;
    if (gateMeta) gateMeta.textContent = subtitle;
    if (holding) {
      startGate.classList.add('is-preparing');
      if (gatePrepWrap) gatePrepWrap.hidden = false;
      startGate.focus({ preventScroll: true });
    }
    let started = false;
    try {
      await job();
      started = true;
    } catch {
      try { await callbacks.onStartFailed?.(); } catch {}
      if (gateMeta) gateMeta.textContent = 'Could not start. Please try again.';
    } finally {
      startGate.classList.remove('is-preparing');
      startGate.removeAttribute('aria-busy');
      for (const button of controls) button.disabled = false;
      if (!started) $(choice)?.focus({ preventScroll: true });
    }
    return started;
  };
  const startStoryFromGate = async () => {
    if (!gateIdle() || !await holdGate(!!callbacks.isStartPending?.(), 'btnStartStory',
      () => callbacks.onStartExperience?.(gateSoundOn))) return;
    closeStartGate();
    syncAudioUi(callbacks.onGetAudioMix?.());
  };
  const startExploreFromGate = async () => {
    if (!gateIdle()) return;
    if (callbacks.isEnginePending?.() && !await holdGate(true, 'btnStartExplore',
      () => callbacks.onWaitForEngine?.(gateSoundOn))) return;
    closeStartGate();
    await callbacks.onStartExplore?.('discover', gateSoundOn);
    syncAudioUi(callbacks.onGetAudioMix?.());
  };
  // The sound first, then the whole screen. Both must be asked for inside the click itself.
  const startWith = begin => () => {
    if (!gateIdle()) return;
    void begin();
    void displayMode.start();
  };
  $('btnStartStory')?.addEventListener('click', startWith(startStoryFromGate));
  $('btnStartExplore')?.addEventListener('click', startWith(startExploreFromGate));

  // The list and the kinds of star share one scroll area.
  function showMapPane(pane = el.caseList) {
    el.dockMore.hidden = pane !== el.dockMore;
    el.btnDockFilters.setAttribute('aria-expanded', String(!el.dockMore.hidden));
    el.caseList.hidden = pane !== el.caseList;
    el.btnMapResults.hidden = !el.caseList.hidden;
    el.mapFooter.hidden = el.caseList.hidden;
  }
  const compactChart = matchMedia('(max-width: 760px), (max-height: 460px)');
  // The list belongs to the free flight. At a star it waits, and it is open again on the way back.
  let ringsWanted = true, warpWanted = false, starsReached = false;
  function placeStars() {
    const shown = starsOpen && lastModeState.mode === 'free';
    el.mapDock.hidden = !shown;
    el.btnStars.setAttribute('aria-expanded', String(shown));
    document.body.classList.toggle('stars-open', shown);
    if (!shown) hideMapChart(false);
    callbacks.onRings?.(shown && ringsWanted);
    callbacks.onDiscWarp?.(shown && warpWanted);
    callbacks.onRoom?.();
  }
  function setStarsOpen(on, focus = true) {
    if (starsOpen === on) return;
    starsOpen = on;
    starsReached = false;
    placeStars();
    if (focus) (on ? el.btnCollapseDock : el.btnStars).focus({ preventScroll: true });
  }
  /** Opens the list. Its stars belong to the Milky Way, so from elsewhere the flight goes there first. */
  function openStars() {
    if (lastModeState.mode !== 'free') callbacks.onSetMode('free');
    setStarsOpen(true);
    if (!starsNear) callbacks.onFreeStop?.('discover');
  }
  /** The middle of the picture beside the open list, in parts of the window, or nothing where the list leaves the middle free. */
  function freeCentre() {
    if (!starsOpen || el.mapDock.hidden || !(compactChart.matches || innerWidth < 1200)) return null;
    const list = el.mapDock.getBoundingClientRect(), bar = $('storyBar').getBoundingClientRect().bottom;
    return list.width > innerWidth * .7 ? { x: .5, y: (bar + list.top) / 2 / innerHeight } : { x: (list.right + innerWidth) / 2 / innerWidth, y: .5 };
  }
  let starsNear = true;
  /** The free flight tells where it is. near: among the stars of the Milky Way. The list closes when a journey has led away from them. */
  function starsAt(near, moving) {
    starsNear = near;
    if (near) starsReached = true;
    else if (starsOpen && starsReached && !moving) setStarsOpen(false, el.mapDock.contains(document.activeElement));
  }
  el.btnCollapseDock.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); setStarsOpen(false); });
  el.btnStars.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); if (starsOpen) setStarsOpen(false); else openStars(); });
  el.btnDockFilters.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    showMapPane(el.dockMore.hidden ? el.dockMore : el.caseList);
  });
  el.btnMapResults.addEventListener('click', () => {
    showMapPane();
    (el.caseList.querySelector('button[tabindex="0"]') || el.caseSearch).focus();
  });
  // Keep the entire result set to one Tab stop. Arrow keys move between
  // native buttons, including the control that reveals the remaining stars.
  el.caseList.addEventListener('focusin', ev => {
    const current = ev.target.closest('button');
    if (!current || current.tabIndex === 0) return;
    const previous = el.caseList.querySelector('button[tabindex="0"]');
    if (previous) previous.tabIndex = -1;
    current.tabIndex = 0;
  });
  el.caseList.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
    const row = ev.target.closest('button');
    if (!row) return;
    const target = { ArrowDown: row.nextElementSibling, ArrowUp: row.previousElementSibling,
      Home: el.caseList.firstElementChild, End: el.caseList.lastElementChild }[ev.key];
    // The arrows belong to the list here and not to the flight.
    if (target || ev.key.startsWith('Arrow')) { ev.preventDefault(); ev.stopPropagation(); target?.focus(); }
  });
  el.mapDock.addEventListener('keydown', ev => {
    if (ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.target === el.caseSearch && (ev.key === 'ArrowDown' || ev.key === 'Enter')) {
      ev.preventDefault();
      showMapPane();
      el.caseList.querySelector('button')?.focus();
    }
    if (ev.key !== 'Escape') return;
    ev.preventDefault();
    ev.stopPropagation();
    if (el.caseList.hidden) {
      showMapPane();
      el.btnDockFilters.focus();
    } else if (ev.target === el.caseSearch && el.caseSearch.value) {
      el.caseSearch.value = '';
      renderCaseList();
    } else setStarsOpen(false);
  });

  const openMethodsDialog = (sectionId = null) => {
    el.freeBar?.setAttribute('inert', '');
    if (!el.methodsDialog.open) el.methodsDialog.showModal();
    const applyScroll = () => {
      const body = el.methodsBody;
      if (!body) return;
      if (sectionId) {
        const target = body.querySelector(`#${sectionId}`);
        if (target) {
          const top = Math.max(0, body.scrollTop + target.getBoundingClientRect().top - body.getBoundingClientRect().top - 14);
          body.scrollTop = top;
        }
      } else {
        body.scrollTop = 0;
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(applyScroll));
  };
  el.btnMethods.addEventListener('click', () => openMethodsDialog());
  el.dataBadge.addEventListener('click', () => openMethodsDialog());
  document.addEventListener('click', ev => {
    if (ev.target?.closest?.('[data-open-credits]')) {
      ev.preventDefault();
      openMethodsDialog('m-credits');
      el.methodsBody.querySelector('#m-credits')?.focus({ preventScroll: true });
    } else if (ev.target?.closest?.('[data-open-projects]')) {
      ev.preventDefault();
      openMethodsDialog('m-projects');
    }
  });
  el.methodsDialog.addEventListener('close', () => el.freeBar?.removeAttribute('inert'));
  el.btnCloseMethods.addEventListener('click', () => el.methodsDialog.close());
  el.methodsDialog.addEventListener('click', ev => { if (ev.target === el.methodsDialog) el.methodsDialog.close(); });
  const displayMode = bindDisplayMode();

  const onLayerPillClick = ev => {
    const btn = ev.target.closest('.f-pill[data-filter]');
    if (!btn) return;
    if (!FILTER_BY_KEY.has(btn.dataset.filter)) return;
    callbacks.onUiSfx?.('filter');
    chooseKind(btn.dataset.filter);
  };
  function chooseKind(key) {
    el.caseSearch.value = '';
    showStarKind(key);
    callbacks.onMapFilter(key);
  }
  /** Shows a kind that is chosen already, in the list and on the buttons. A search stays: a visit to a star outside the kind ends the kind. */
  function showStarKind(key) {
    activeLayerFilter = key;
    markMapFilters();
    renderCaseList(el.caseSearch.value);
  }
  el.filterPills.addEventListener('click', onLayerPillClick);
  el.btnAllStars.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    chooseKind('all');
    el.btnStars.focus({ preventScroll: true });
  });
  const pressed = (button, on) => { button.classList.toggle('is-active', on); button.setAttribute('aria-pressed', String(on)); };
  el.btnRings.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    pressed(el.btnRings, ringsWanted = !ringsWanted);
    callbacks.onRings?.(ringsWanted);
  });
  el.btnWarpToggle.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    pressed(el.btnWarpToggle, warpWanted = !warpWanted);
    callbacks.onDiscWarp?.(warpWanted);
  });
  function hideMapChart(restoreFocus = true) {
    el.hrPanel.hidden = true;
    el.btnHrToggle.classList.remove('is-active');
    el.btnHrToggle.setAttribute('aria-pressed', 'false');
    if (restoreFocus) el.btnHrToggle.focus({preventScroll: true});
  }
  el.btnHrToggle.addEventListener('click', () => {
    if (!el.hrPanel.hidden) return hideMapChart();
    el.hrPanel.hidden = false;
    el.btnHrToggle.classList.add('is-active');
    el.btnHrToggle.setAttribute('aria-pressed', 'true');
    el.btnCloseHr.focus({preventScroll: true});
    requestAnimationFrame(() => hrDiagram.draw());
  });
  el.btnCloseHr.addEventListener('click', () => hideMapChart());
  el.hrPanel.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return;
    ev.stopPropagation();
    hideMapChart();
  });
  el.btnCopyId?.addEventListener('click', async () => {
    if (!currentCase?.source_id) return;
    try { await navigator.clipboard.writeText(currentCase.source_id); el.btnCopyId.textContent = 'Copied'; }
    catch { el.btnCopyId.textContent = currentCase.source_id.slice(-6); }
    setTimeout(() => { if (el.btnCopyId) el.btnCopyId.textContent = 'Copy ID'; }, 1400);
  });
  const setLcZoom = (next) => {
    curveTools.stop();
    const real = resolveLc(currentCase);
    const hasReal = !!(real && Array.isArray(real.t_day) && real.t_day.length > 0);
    const oldWin = hasReal ? getLcWindow(currentCase, real) : [1660, 3675];
    lcZoomed = !!next;
    if (el.btnLcZoom) {
      el.btnLcZoom.classList.toggle('is-on', lcZoomed);
      el.btnLcZoom.textContent = lcZoomed ? 'Full' : 'Zoom';
    }
    if (currentCase) updateLcCaption(currentCase, real);
    const newWin = hasReal ? getLcWindow(currentCase, real) : [1660, 3675];
    callbacks.onToggleLcZoom?.(oldWin, newWin);
  };
  el.btnLcZoom?.addEventListener('click', () => setLcZoom(!lcZoomed));
  el.caseSearch.addEventListener('input', () => {
    showMapPane();
    renderCaseList(el.caseSearch.value);
  });
  el.mapFooter.addEventListener('click', ev => {
    const stop = ev.target.closest('[data-stop]')?.dataset.stop;
    if (stop) callbacks.onFreeStop?.(stop);
  });

  el.btnCloseCase.addEventListener('click', () => callbacks.onCloseCase());
  const filmCurve=$('btnFilmCurve');
  const filmOrigin={x:.5,y:.5,scale:1};
  const smallFilm=window.matchMedia('(max-width: 1050px), (max-aspect-ratio: 6/5), (max-height: 610px)');
  let measureFilm=true,measureStudy=true;
  let open=null,measureOpen=true;
  const invalidateFilm=()=>{measureFilm=measureStudy=measureOpen=true};
  const studyOrigin={x:.5,y:.5,scale:1};
  let useStudyOrigin=false;
  function studyLayout(){
    if(!smallFilm.matches||el.caseDrawer.hidden||
        document.body.classList.contains('hud-hidden')||document.body.classList.contains('cinema-view'))return null;
    if(measureStudy){
      const w=innerWidth,h=innerHeight,rect=el.caseDrawer.getBoundingClientRect();
      const stacked=rect.width>w*.70&&rect.top>h*.25;
      useStudyOrigin=rect.width>1&&rect.height>1&&(stacked||rect.left>w*.34);
      const cc=!document.body.classList.contains('cc-off')&&!!narration.caseCues?.[currentCase?.id];
      const top=Math.max(42,document.querySelector('.topbar')?.getBoundingClientRect().bottom||0)+(stacked&&cc&&w<=640?71:6);
      const available=stacked?rect.top-top:h-top-(cc&&w<=640?74:0);
      studyOrigin.x=stacked?.5:Math.max(.22,rect.left/(2*w));
      studyOrigin.y=Math.max(.2,Math.min(.5,(top+available*.5)/h));
      studyOrigin.scale=stacked?Math.min(1.35,Math.max(.66,available/Math.min(h*.4,w*.63))):.93;
      studyOrigin.height=stacked?Math.max(0,2*Math.min(studyOrigin.y-top/h,rect.top/h-studyOrigin.y)):null;
      measureStudy=false;
    }
    return useStudyOrigin?studyOrigin:null;
  }
  // The part of the window that the case card and the bar above it leave free: its middle and size as shares.
  // A card at the side leaves the band between the top bar and the one below the picture, a card across the
  // window the band between both bars and itself.
  const wholeArea={x:.5,y:.5,width:1,height:1};
  function openArea(){
    const page=document.body.classList;
    if(page.contains('hud-hidden')||page.contains('cinema-view'))return wholeArea;
    if(measureOpen&&el.caseDrawer.offsetWidth){
      const card=el.caseDrawer.getBoundingClientRect(),side=card.left/innerWidth;
      const [top,bar]=['.topbar','#centreView'].map(name=>document.querySelector(name)?.getBoundingClientRect());
      const beside=side>.34,above=Math.max(0,top?.bottom||0,!beside&&bar?.bottom||0);
      const below=beside?bar?.height?bar.top:innerHeight:card.top;
      const height=Math.max(.05,(below-above)/innerHeight);
      open={x:beside?side/2:.5,y:Math.min(1,above/innerHeight+height/2),width:beside?side:1,height};
      measureOpen=false;
    }
    return open;
  }
  const filmObserver=new ResizeObserver(()=>{invalidateFilm();placeGiantsRuler();});
  filmObserver.observe(el.caseDrawer);
  filmObserver.observe(el.transport);
  window.addEventListener('resize',()=>{invalidateFilm();placeGiantsRuler();},{passive:true});
  // Reserve stable caption space so the camera never bobs as a line changes.
  function filmLayout(){
    if(!smallFilm.matches||el.caseDrawer.hidden)return null;
    if(measureFilm){
      const w=innerWidth,h=innerHeight,rect=el.caseDrawer.getBoundingClientRect();
      if(w<=h){
        const ceiling=Math.min(h*.29,155);
        const space=Math.max(1,rect.top-ceiling);
        filmOrigin.x=.5;
        filmOrigin.y=(ceiling+space*.5)/h;
        filmOrigin.scale=Math.min(1.20,space/Math.min(h*.56,w*.70));
      }else if(h<=460){
        // The label sits above the right-hand card. Reserve a fixed caption
        // band on the left, even while the narration is between sentences.
        const ceiling=Math.ceil(document.querySelector('.topbar').getBoundingClientRect().bottom);
        const text=getComputedStyle(el.subtitleText);
        const lines=rect.left<308?3:2;
        const captions=Math.ceil(lines*parseFloat(text.lineHeight)+parseFloat(text.paddingBlockStart)+
          parseFloat(text.paddingBlockEnd)+parseFloat(text.borderTopWidth)+parseFloat(text.borderBottomWidth));
        const floor=h-parseFloat(getComputedStyle(el.subtitleWrap).bottom)-captions;
        const space=Math.max(1,floor-ceiling);
        // The largest Act 6 photosphere spans just under 59% of the
        // unscaled frame height. Leave ten CSS pixels clear on either side.
        filmOrigin.x=rect.left*.5/w;
        filmOrigin.y=(ceiling+space*.5)/h;
        filmOrigin.scale=Math.min(1,Math.max(.25,(Math.min(space,rect.left)-20)/(h*.59)));
      }else{
        const ceiling=Math.min(h*.24,84);
        const floor=h-Math.max(138,h*.18);
        filmOrigin.x=rect.left*.5/w;
        filmOrigin.y=Math.min(.48,(floor+ceiling)*.5/h);
        filmOrigin.scale=Math.min(1,Math.max(.60,(floor-ceiling)/(h*.465)));
      }
      measureFilm=false;
    }
    return filmOrigin;
  }
  const setFilmCurve=open=>{
    filmCurve.setAttribute('aria-expanded',String(open));
    filmCurve.textContent=open?'Hide curve':'Light curve';
    el.caseDrawer.classList.toggle('shows-curve',open);
  };
  filmCurve.addEventListener('click',()=>{
    setFilmCurve(!el.caseDrawer.classList.contains('shows-curve'));
    callbacks.onUiSfx?.('filter');
  });
  // On a phone the panel is a sheet at the bottom. What stands on it needs its height, open or folded.
  new ResizeObserver(() => document.body.style.setProperty('--case-sheet', el.caseDrawer.offsetHeight + 'px')).observe(el.caseDrawer);
  el.btnToggleDrawer?.addEventListener('click', () => {
    const compact = el.caseDrawer.classList.toggle('is-compact');
    if(compact)curveTools.stop();
    el.btnToggleDrawer.textContent = compact ? '+' : '−';
    el.btnToggleDrawer.setAttribute('aria-expanded', String(!compact));
    callbacks.onUiSfx?.('filter');
  });
  el.btnReplayCase?.addEventListener('click', () => {
    curveTools.stop();
    if (currentCase) callbacks.onReplayCaseVoice?.(currentCase.id);
  });
  $('watchCase').addEventListener('click',()=>{
    const slot=filmSlot(currentCase);
    if(slot&&!uiRehearsal)callbacks.onFilmScene?.(slot.start);
  });
  el.btnInspectFull?.addEventListener('click', () => {
    if (currentCase) callbacks.onInspectFullCase?.(currentCase.id);
  });
  for (const button of el.caseDrawer.querySelectorAll('[data-fly-solar]')) {
    button.addEventListener('click', () => {
      callbacks.onUiSfx?.('filter');
      callbacks.onFlySolar?.();
    });
  }
  el.btnFreeLabels?.addEventListener('click', () => {
    freeLabelsVisible = !freeLabelsVisible;
    if (!freeLabelsVisible) markers.hide();
    el.btnFreeLabels.classList.toggle('is-on', freeLabelsVisible);
    el.btnFreeLabels.setAttribute('aria-pressed', String(freeLabelsVisible));
    callbacks.onUiSfx?.('filter');
  });
  el.btnFreeMissions?.addEventListener('click', () => {
    showAllMissions = !showAllMissions;
    if (showAllMissions && !freeLabelsVisible) {
      freeLabelsVisible = true;
      el.btnFreeLabels?.classList.add('is-on');
      el.btnFreeLabels?.setAttribute('aria-pressed', 'true');
    }
    el.btnFreeMissions.classList.toggle('is-on', showAllMissions);
    el.btnFreeMissions.setAttribute('aria-pressed', String(showAllMissions));
    syncMissionTray();
    callbacks.onUiSfx?.('filter');
  });
  el.caseCounter.addEventListener('click',()=>{
    if(!studySequence)return;
    callbacks.onCloseCase();
    starIndex.open({resume:true,fromResults:true});
  });
  const getStepList = () => studySequence||(visibleList.some(c => c.id === currentCase?.id) ? visibleList : allStars);
  el.btnPrevCase.addEventListener('click', () => {
    if (currentCase?.isAlphaCen) { stepAlphaBody(-1); return; }
    if (!ownList() && storyWalk.step(-1)) return;
    const list = getStepList();
    const cur = list.findIndex(c => c.id === currentCase?.id);
    const next = (cur >= 0 ? cur - 1 + list.length : list.length - 1) % list.length;
    if(studySequence)steppingTo=list[next].id;
    callbacks.onWarpToCase(list[next].id, true);
  });
  el.btnNextCase.addEventListener('click', () => {
    if (currentCase?.isAlphaCen) { stepAlphaBody(1); return; }
    if (!ownList() && storyWalk.step(1)) return;
    const list = getStepList();
    const cur = list.findIndex(c => c.id === currentCase?.id);
    const next = (cur >= 0 ? cur + 1 : 0) % list.length;
    if(studySequence)steppingTo=list[next].id;
    callbacks.onWarpToCase(list[next].id, true);
  });
  const setPhasePlayLabel = (playing) => {
    if (!el.btnPhasePlay) return;
    const on = !!playing;
    if(on)curveTools.stop();
    el.btnPhasePlay.textContent = on ? '❚❚ Pause' : '▶ Play';
    el.btnPhasePlay.classList.toggle('is-on', on);
    el.btnPhasePlay.setAttribute('aria-pressed', String(on));
  };
  const setPhaseTrackState = (on) => {
    if (!el.btnPhaseTrack) return;
    el.btnPhaseTrack.classList.toggle('is-on', !!on);
    el.btnPhaseTrack.setAttribute('aria-pressed', String(!!on));
  };
  el.btnPhasePlay.addEventListener('click', () => {
    setPhasePlayLabel(callbacks.onTogglePhasePlay());
  });
  el.btnPhaseTrack?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    setPhaseTrackState(callbacks.onTogglePhaseTrack?.());
  });
  el.btnRawPng.addEventListener('click', () => {
    if (!currentCase) return;
    const title = currentCase.publicId || currentCase.id;
    el.pngNote.textContent = `${title} · Gaia DR4 diagnostic plot. Times are BJD minus 2455197.5.`;
    showImage(`${SITE.assetRoot}fig/${currentCase.id}.png`, `Gaia DR4 light curve for ${title}`,
      `${title} diagnostic light curve`, false);
  });
  el.btnClosePng.addEventListener('click', () => el.pngDialog.close());
  el.pngDialog.addEventListener('close', () => dropImage.pngImg?.());
  el.pngDialog.addEventListener('click', ev => { if (ev.target === el.pngDialog) el.pngDialog.close(); });
  const centreView = createCentreView(el.caseDrawer, {
    onView: view => { callbacks.onUiSfx?.('filter'); callbacks.onCentreView?.(view); },
    onPause: () => { callbacks.onUiSfx?.('filter'); callbacks.onToggleAlphaCenOrbits?.(); },
    onYear: year => callbacks.onCentreYear?.(year),
    onLayout: () => { invalidateFilm(); callbacks.onCentreLayout?.(); }
  });
  el.btnExitFree.addEventListener('click', () => {
    if (document.body.classList.contains('has-solar-focus') && callbacks.onClearSolarFocus) {
      callbacks.onUiSfx?.('filter');
      callbacks.onClearSolarFocus();
    } else {
      callbacks.onLeaveExplore?.();
    }
  });

  let freeIdleTimer = null, starToldTimer = null;
  const freeTutDone = new Set();
  // Context tips share the same actions as the dock, catalogue and inspector.
  const eiEl = $('exploreIntro');
  const eiKicker = $('eiKicker');
  const eiTitle = $('eiTitle');
  const eiBody = $('eiBody');
  const eiDots = $('eiDots');
  const btnEiBack = $('btnEiBack');
  const btnEiNext = $('btnEiNext');
  let eiIdx = 0;
  let guideOpener = null;

  function guideNavigate(action) {
    const opener = guide.focusTarget();
    if (isExploreIntroOpen()) hideExploreIntro();
    else if (!guide.practice.active) opener?.focus({ preventScroll: true });
    const jump = node => {
      if (!node) return;
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      node.focus({ preventScroll: true });
    };
    if (action === 'star') {
      // Prefer a ring visible right now. A compact view or a hidden Markers
      // layer must still provide a one-action route into the study.
      const id = document.querySelector('#storyNames .story-name.on')?.dataset.object;
      const star = allStars.find(s => s.id === id && !s.isContext && !isActiveNucleus(s)) ||
        allStars.find(s => s.isShowcase && !s.isContext && !isActiveNucleus(s));
      if (star) callbacks.onWarpToCase(star.id);
      else starIndex.open();
    } else if (action === 'list') {
      openStars();
    } else if (action === 'stories') {
      storyWalk.start();
    } else if (action === 'curve' || action === 'evidence') {
      if (el.caseDrawer.classList.contains('is-compact')) el.btnToggleDrawer.click();
      if (action === 'evidence') $('readCase').click();
      else {
        el.caseLcBox.scrollIntoView({ block: 'center', inline: 'nearest' });
        $('phaseSlider').focus({ preventScroll: true });
      }
    } else if (action === 'pair' || action === 'proxima') {
      if (el.caseDrawer.classList.contains('is-compact')) el.btnToggleDrawer.click();
      chooseAlphaBody(action === 'pair' ? 'ab' : 'proxima');
      jump(el.btnAcFirst);
    } else if (action === 'sizes') {
      jump(el.giantsSelect);
    } else if (action === 'places' || action === 'nebulae') {
      $('chooseStop').click();
      if (action === 'nebulae') $('destKinds').querySelector('[data-kind="nebulae"]').click();
    } else if (action === 'record') {
      // The entry opens from the panel at the edge, and closing it leads back there.
      const part = name => document.querySelector('#viewInfo' + name);
      // The panel comes a moment after a flight has ended.
      // Whoever touches anything else in the meantime wants something else.
      let waits = true;
      const stop = () => { waits = false; for (const kind of ['pointerdown', 'keydown', 'wheel']) removeEventListener(kind, stop, true); };
      for (const kind of ['pointerdown', 'keydown', 'wheel']) addEventListener(kind, stop, true);
      const open = left => {
        if (!waits) return;
        const panel = part('Panel'), here = !!panel?.parentElement && !panel.parentElement.closest('[hidden], .is-away');
        if (here && panel.hidden) part('Btn').click();
        if (here && !panel.hidden) { stop(); part('More').click(); }
        else if (left) setTimeout(open, 100, left - 1);
        else stop();
      };
      open(12);
    } else if (action === 'back') {
      $('chartBack').click();
    } else if (action === 'survey') {
      $('btnFreeSurvey').click();
    } else {
      chooseFreeStop(action);
    }
  }

  const guide = createExploreGuide({
    navigate: guideNavigate,
    release: cancel => callbacks.onPracticeRelease(cancel),
    tells: () => !!callbacks.starTells?.(),
    voice: step => callbacks.onFlightVoice?.(step),
    talking: () => !!callbacks.flightTells?.(),
    // The question leaves the open list of stars alone. The lesson needs the whole sky.
    quiet: asked => { markers.dismiss(); setAudioPopover(false); if (!asked) setStarsOpen(false, false); },
    openGuide: overview => showExploreIntro({ force: true, overview }),
    mode: () => lastModeState.mode,
    markersVisible: () => freeLabelsVisible,
    rehearsing: () => uiRehearsal,
    // The free flight has two short lessons of its own (free-flight.js). Nothing else explains itself unasked.
    tips: false,
    stars: allStars.length
  });

  function showModeLesson(mode) {
    if (uiRehearsal) return;
    if (mode === 'case' && currentCase) {
      const level = currentCase.isAlphaCen ? 'alpha' : currentCase.isScaleGiants ? 'giants'
        : currentCase.isContext ? 'object' : 'star';
      guide.arrive(level);
    } else {
      guide.arrive(null);
    }
  }

  const EI_SLIDES = [
    { title: 'Choose a star' },
    {
      title: 'How to fly',
      html: `<div class="ft-grid ft-desktop">
        <div class="ft-step" data-step="move">
          <div class="ft-vis ft-wasd" aria-hidden="true">
            <div class="ft-row"><kbd class="is-pulse" data-keys="w">W</kbd></div>
            <div class="ft-row"><kbd data-keys="a">A</kbd><kbd data-keys="s">S</kbd><kbd data-keys="d">D</kbd></div>
          </div>
          <div class="ft-label"><b>Fly</b><span>Hold <span data-keys="wasd">WASD</span> or the arrow keys</span></div>
        </div>
        <div class="ft-step" data-step="look">
          <div class="ft-vis" aria-hidden="true">
            <svg class="ft-ico ft-drag-ico" viewBox="0 0 44 30" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="16" y="5" width="12" height="20" rx="6"/>
              <line x1="22" y1="9" x2="22" y2="13" stroke-linecap="round"/>
              <path class="ft-arr" d="M11 15H4m0 0 3-3m-3 3 3 3M33 15h7m0 0-3-3m3 3-3 3" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="ft-label"><b>Look around</b><span>Drag the view</span></div>
        </div>
        <div class="ft-step" data-step="alt">
          <div class="ft-vis ft-alt" aria-hidden="true">
            <div class="ft-row"><kbd>Space &#8593;</kbd><kbd><span data-keys="q">Q</span> &#8595;</kbd></div>
            <div class="ft-row"><kbd class="is-wide">Shift · boost</kbd></div>
          </div>
          <div class="ft-label"><b>Height</b><span>Space up · <span data-keys="q">Q</span> down</span></div>
        </div>
        <div class="ft-step" data-step="speed">
          <div class="ft-vis" aria-hidden="true">
            <svg class="ft-ico" viewBox="0 0 44 30" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="8" y="5" width="12" height="20" rx="6"/>
              <line class="ft-wheel" x1="14" y1="9" x2="14" y2="13" stroke-linecap="round"/>
              <circle cx="31" cy="15" r="2.2" fill="currentColor" stroke="none"/>
              <circle cx="31" cy="15" r="6" stroke-dasharray="2.2 2.2"/>
            </svg>
          </div>
          <div class="ft-label"><b>Wheel</b><span>Scroll to fly forwards or back</span></div>
        </div>
      </div>
      <p class="ei-hint ei-pointer">Hold Shift to fly faster.</p>
      <div class="ft-grid ft-touch">
        <div class="ft-step" data-step="look">
          <div class="ft-vis" aria-hidden="true">
            <svg class="ft-ico" viewBox="0 0 44 30" fill="none" stroke="currentColor" stroke-width="1.5">
              <circle cx="22" cy="15" r="4"/>
              <circle cx="22" cy="15" r="7.8" stroke-dasharray="2.2 2.2" opacity="0.55"/>
              <path class="ft-arr" d="M10 15H4m0 0 3-3m-3 3 3 3M34 15h6m0 0-3-3m3 3-3 3" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="ft-label"><b>Look around</b><span>Drag with one finger</span></div>
        </div>
        <div class="ft-step" data-step="move">
          <div class="ft-vis" aria-hidden="true">
            <svg class="ft-ico" viewBox="0 0 44 30" fill="none" stroke="currentColor" stroke-width="1.5">
              <circle cx="15" cy="19" r="3.4"/>
              <circle cx="29" cy="11" r="3.4"/>
              <path class="ft-arr" d="M11 22l-4 3m0 0h3.2M7 25v-3.2M33 8l4-3m0 0h-3.2M37 5v3.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="ft-label"><b>Fly</b><span>Spread two fingers to go forwards. Pinch to go back.</span></div>
        </div>
      </div>`
    },
    { title: 'Where next?' }
  ];
  const renderExploreIntro = () => {
    const s = EI_SLIDES[eiIdx] || EI_SLIDES[0];
    const page = guide.lesson();
    eiKicker.textContent = `Guide · ${eiIdx + 1} / ${EI_SLIDES.length}`;
    eiTitle.textContent = eiIdx === 0 ? page.title : eiIdx === 1 && page.orbit ? 'Move around' : s.title;
    eiBody.scrollTop = 0;
    $('eiPractice').hidden = eiIdx !== 0;
    if (eiIdx !== 1) {
      guide.fullPage(eiBody, eiIdx === 2);
    } else if (page.orbit) {
      const turn = 'Drag to orbit the object.';
      eiBody.textContent = turn + ' ' + page.controls;
    } else {
      eiBody.innerHTML = s.html;
      keyLetters().label(eiBody);
      freeTutDone.forEach(step => {
        eiBody.querySelectorAll(`.ft-step[data-step="${step}"]`).forEach(el => el.classList.add('is-done'));
      });
    }
    if (eiDots) Array.from(eiDots.children).forEach((d, i) => d.classList.toggle('is-on', i === eiIdx));
    if (btnEiBack) btnEiBack.hidden = eiIdx === 0;
    if (btnEiNext) btnEiNext.textContent = eiIdx >= EI_SLIDES.length - 1 ? 'Done' : 'Next →';
  };
  const hideExploreIntro = (restore = true) => {
    if (!eiEl || eiEl.hidden) return;
    eiEl.classList.remove('is-visible');
    eiEl.hidden = true;
    if (restore) {
      const target = document.body.classList.contains('cinema-view') ? $('btnLeaveCinema')
        : guideOpener?.getClientRects().length ? guideOpener : guide.focusTarget();
      target?.focus({ preventScroll: true });
    }
    guideOpener = null;
  };
  const showExploreIntro = ({ force = false, controls = false, overview = false } = {}) => {
    if (!eiEl || (!force && guide.skipped) || uiRehearsal || lastModeState.mode === 'film') return;
    markers.dismiss();
    if (guide.practice.active) guide.practice.stop(true, false);
    guideOpener = lastModeState.mode === 'free' ? $('btnFreeGuide') : $('btnHelp');
    guide.hide();
    if (force) freeTutDone.clear();
    eiIdx = overview ? 2 : controls ? 1 : 0;
    renderExploreIntro();
    eiEl.hidden = false;
    eiEl.focus({ preventScroll: true });
    requestAnimationFrame(() => { if (!eiEl.hidden) eiEl.classList.add('is-visible'); });
  };
  const isExploreIntroOpen = () => !!(eiEl && !eiEl.hidden);
  // The reference sheet is non-modal. Keep the sky available for practice.
  // Choosing a different control closes it, including on entry to Cinema.
  document.addEventListener('click', ev => {
    if (!isExploreIntroOpen() || eiEl.contains(ev.target) ||
        ev.target.closest?.('#btnFreeGuide, #btnHelpGuide, #btnExploreHint, #view')) return;
    // The panel about the view opens and folds by itself after an arrival. That is no choice of the visitor.
    if (!ev.isTrusted && ev.target.closest?.('#viewInfoBtn')) return;
    hideExploreIntro(false);
  }, { capture: true });

  $('btnEiRoutes').addEventListener('click', () => {
    eiIdx = 2;
    renderExploreIntro();
    eiEl.focus({ preventScroll: true });
  });
  $('btnEiClose')?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); hideExploreIntro(true); });

  btnEiBack?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); if (eiIdx > 0) { eiIdx--; renderExploreIntro(); } });
  btnEiNext?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    if (eiIdx < EI_SLIDES.length - 1) { eiIdx++; renderExploreIntro(); }
    else hideExploreIntro(true);
  });

  const isControlsGuideOpen = () => isExploreIntroOpen() && eiIdx === 1 && !guide.lesson().orbit;
  const markFreeTutStep = (step) => {
    if (!isControlsGuideOpen() || !step || freeTutDone.has(step)) return;
    freeTutDone.add(step);
    eiBody?.querySelectorAll(`.ft-step[data-step="${step}"]`).forEach(s => s.classList.add('is-done'));
  };
  $('freeSpeedWrap')?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    callbacks.onResetFreeSpeed?.();
  });
  $('btnFreeGuide')?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    if (isExploreIntroOpen()) hideExploreIntro(true);
    else showExploreIntro({ force: true });
  });
  window.addEventListener('keydown', ev => {
    if (!isControlsGuideOpen() || ev.ctrlKey || ev.metaKey || ev.altKey ||
        document.querySelector('dialog[open]') || ev.target?.matches?.('input, textarea, select, [contenteditable=true]') ||
        (ev.key === ' ' && ev.target?.tagName === 'BUTTON')) return;
    const k = flightKey(ev);
    if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) markFreeTutStep('move');
    else if (k === ' ' || k === 'q' || ev.key === 'Shift') markFreeTutStep('alt');
  }, { passive: true });
  let ftDragStart = null, ftPinch = null;
  const viewCanvas = document.getElementById('view');
  viewCanvas?.addEventListener('pointerdown', ev => {
    if (isControlsGuideOpen()) ftDragStart = ev.isPrimary === false ? null : [ev.clientX, ev.clientY, ev.pointerId];
  }, { passive: true });
  window.addEventListener('pointermove', ev => {
    if (!ftDragStart || ev.pointerId !== ftDragStart[2] || !isControlsGuideOpen()) return;
    if (Math.hypot(ev.clientX - ftDragStart[0], ev.clientY - ftDragStart[1]) > 14) {
      ftDragStart = null;
      markFreeTutStep('look');
    }
  }, { passive: true });
  window.addEventListener('pointerup', () => { ftDragStart = null; }, { passive: true });
  // Heard on the way down: in the free flight the wheel is taken before it reaches the view.
  window.addEventListener('wheel', ev => {
    if (ev.target === viewCanvas && isControlsGuideOpen()) markFreeTutStep('speed');
  }, { capture: true, passive: true });
  const fingerGap = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  viewCanvas?.addEventListener('touchstart', ev => {
    ftPinch = isControlsGuideOpen() && ev.touches.length === 2 ? fingerGap(ev.touches) : null;
  }, { passive: true });
  viewCanvas?.addEventListener('touchmove', ev => {
    if (ftPinch === null || ev.touches.length !== 2 || !isControlsGuideOpen()) return;
    if (Math.abs(fingerGap(ev.touches) - ftPinch) > 4) {
      ftPinch = null;
      markFreeTutStep('move');
    }
  }, { passive: true });

  const resetFreeIdle = () => {
    document.body.classList.remove('free-idle');
    if (freeIdleTimer) clearTimeout(freeIdleTimer);
    if (!document.body.classList.contains('in-free')) return;
    freeIdleTimer = setTimeout(() => {
      if (document.body.classList.contains('in-free') && !isExploreIntroOpen() && !guide.open && !el.freeBar?.matches(':hover') && !document.querySelector('.topbar:hover')) {
        document.body.classList.add('free-idle');
      }
    }, 3600);
  };
  window.addEventListener('pointermove', resetFreeIdle, { passive: true });
  window.addEventListener('pointerdown', resetFreeIdle, { passive: true });

  let lastVeilKey = '';
  // Per-frame HUD writes touch the DOM only when the visible value changes: identical textContent,
  // innerHTML or inline-style writes still invalidate style/layout and repaint the blurred
  // (backdrop-filter) HUD layers every frame, which shows up as frame-time jitter.
  const setText = (node, text) => {
    if (node && node.textContent !== text) node.textContent = text;
  };
  let uiRehearsal = false, rehearsalState = 'idle';
  const RAIL_REHEARSAL_SCALES = ['0.0004', '0.0015', '0.0062', '0.0241', '0.3817'];
  const GATE_PREP_REHEARSAL_WIDTHS = ['8%', '38.4%', '58%', '74.6%', '88%', '100%'];
  const CASE_VEIL_REHEARSAL = [0.96, 0.81, 0.62, 0.43, 0.24, 0.09, 0];
  // Stand-ins for the size badge forms: a giant (radius over 2.2 Suns), a Sun-sized star, a dwarf, a tiny
  // remnant (radius under 0.08 Suns) and a star without a usable distance.
  const SCALE_BADGE_REHEARSAL = [
    { bp_rp: 1.6, abs_g: -1.5 }, { bp_rp: .8, abs_g: 3.8 }, { bp_rp: 1.9, abs_g: 9.5 },
    { bp_rp: .1, abs_g: 12.5 }, { bp_rp: 1, distUncertain: true }
  ].map(raw => ({ bp_rp: raw.bp_rp, raw }));
  let lastRibbonKey = null;
  let beaconDistance = null;
  // ResizeObserver runs before paint, including after the button first
  // appears. Moving its transform never invalidates these measurements.
  let homeLayout, homeTarget, homeX, homeY, homeAngle;
  const homePlace = {}, homeCards = [el.solarCard, el.nebulaCard, $('visitCard'), $('proofLine'), $('qTools'), $('qAsk')].filter(Boolean);
  function measureHome() {
    const button = el.mwBeacon;
    if (button.hidden) return;
    const box = button.getBoundingClientRect();
    const cx = innerWidth / 2, cy = innerHeight / 2;
    const px = box.width / 2 + 9, py = box.height / 2 + 9;
    const roof = document.querySelector('.topbar').getBoundingClientRect();
    const floor = bottomEdge();
    const tag = el.scaleRibbon.getBoundingClientRect();
    homeLayout = {
      cx, cy, side: cx - px, top: roof.bottom + py, bottom: (floor.height ? floor.top : innerHeight) - py,
      tag: { left: tag.left - px, right: tag.right + px, bottom: tag.height ? tag.bottom + py : 0 },
      cards: [...homeCards, document.getElementById('chartActions')].filter(Boolean).map(card => card.getBoundingClientRect()).filter(card => card.width).map(card =>
        ({ left: card.left - px, right: card.right + px, top: card.top - py, bottom: card.bottom + py }))
    };
    positionHome();
  }
  function positionHome() {
    if (!homeLayout || !homeTarget) return;
    const b = el.mwBeacon;
    const { x: bx, y: by, edge } = placeHomePointer(homeLayout, homeTarget, homePlace);
    const icon = edge ? 'mw-arr' : 'mw-dot';
    if (b.firstElementChild.className !== icon) b.firstElementChild.className = icon;
    const x10 = Math.round(bx * 10), y10 = Math.round(by * 10);
    if (homeX !== x10 || homeY !== y10) {
      homeX = x10; homeY = y10;
      b.style.transform = `translate3d(${x10 / 10}px, ${y10 / 10}px, 0) translate(-50%, -50%)`;
    }
    if (edge) {
      const angle = Math.round(homeTarget.angle * 1800 / Math.PI);
      if (homeAngle !== angle) {
        homeAngle = angle;
        b.style.setProperty('--mw-ang', angle / 10 + 'deg');
      }
    }
  }
  const setWarpVeilImpl = (alpha, tint = 'dark') => {
      const a = Math.max(0, Math.min(1, alpha));
      const key = `${tint}:${Math.round(a * 250)}`;
      if (key === lastVeilKey) return;
      lastVeilKey = key;
      const s = a * a * (3 - 2 * a);
      if (tint === 'atmo') {
        const coreA = Math.min(0.52, s * 0.52);
        const midA = Math.min(0.28, s * 0.28);
        const edgeA = Math.min(0.42, 0.24 + s * 0.18);
        el.warpVeil.style.background = `radial-gradient(ellipse at center, rgba(214,234,255,${coreA.toFixed(3)}) 0%, rgba(112,168,224,${midA.toFixed(3)}) 38%, rgba(4,8,16,${edgeA.toFixed(3)}) 100%)`;
        return;
      }
      const centerA = Math.min(1, s * s * 0.96 + s * 0.08);
      const edgeA = Math.min(1, 0.28 + s * 0.72);
      const innerStop = (46 * (1 - s)).toFixed(1);
      el.warpVeil.style.background = `radial-gradient(ellipse at center, rgba(4,6,10,${centerA.toFixed(3)}) ${innerStop}%, rgba(4,6,10,${edgeA.toFixed(3)}) 100%)`;
  };
  return {
    syncStarFilter: syncStarFilterUi,
    syncProximaCard,
    leaveCinema: displayMode.leaveCinema,
    display: displayMode,
    setProgress(pct, msg) {
      el.loaderFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      el.loaderPct.textContent = `${Math.round(pct)}%`;
      if (msg) el.loaderMsg.textContent = msg;
      // The film may be prepared before the engine is complete. From then on the bar follows the film alone.
      if (startGated && !filmPreparing && !document.body.classList.contains('loading')) showStartPrep(pct * BUILD_SHARE, 'Preparing scenes...');
    },
    hideLoader() {
      document.body.classList.remove('loading');
      el.loader.setAttribute('aria-hidden', 'true');
      // Only expose the real start screen or direct link. The film controls stay
      // outside the tab order and accessibility tree while the dialog is open.
      if (!startGated) app.removeAttribute('inert');
      // After its 0.3 s fade the hidden loader would keep restyling its title sheen every frame.
      setTimeout(() => { if (!document.body.classList.contains('loading')) el.loader?.classList.add('is-gone'); }, 450);
    },
    setStartPrep(pct, msg) { filmPreparing = true; showStartPrep(100 * BUILD_SHARE + pct * (1 - BUILD_SHARE), msg); },
    // Chrome rasterizes DOM through Skia Graphite on Dawn, which compiles a GPU pipeline the first time a
    // draw type appears and blocks the GPU thread meanwhile: the first solar row switch (ft 35.5 s, 83 ms)
    // and the first Act 6 drawer + light-curve canvas (ft 194 s, 100-166 ms) stalled the film, and so did
    // the clipped four-stop gradient of the progress rail (Story start, ~110 ms), the backdrop blur behind
    // the subtitles (ft 3 s) and the Earth tribute card with its member-state pins, whose blurred text
    // shadow, fractionally placed label layers and fades compiled three more (ft 45-56 s, 30-60 ms each).
    // Show those exact elements once, in their film state and through their real transitions, under a
    // 0.996-opacity loader, opening or start screen (fully opaque layers would let the compositor skip
    // rasterizing what lies beneath), then restore the film HUD.
    async rehearseUi(caseObj, frame) {
      if (uiRehearsal || typeof frame !== 'function') return;
      uiRehearsal = true;
      rehearsalState = 'running';
      document.body.classList.add('ui-rehearsal');
      const railScale = el.railFill.style.transform;
      // Earth pins: every member state, packed tightly enough that the repulsion pass draws leader lines.
      const cx = window.innerWidth * 0.31 + 0.37, cy = window.innerHeight * 0.42 + 0.61;
      const rehearsalPins = (k) => ESA_MEMBERS.map((m, i) => ({
        code: m.code, name: m.name, hub: !!m.hub, joined: m.joined || null,
        x: cx + (i % 6) * 17.3 + k * 0.29, y: cy + Math.floor(i / 6) * 9.7 + k * 0.17,
        alpha: 0.6 + 0.4 * ((i % 3) / 2)
      }));
      // At least a few frames, too: the scenes may be built at the same time, with long tasks in between.
      const framesFor = async (ms, each) => {
        const until = performance.now() + ms;
        for (let k = 0; k < 48 && (k < 15 || performance.now() < until); k++) { each?.(k); await frame(); }
      };
      let rhCaseOpen = false;
      let rhSolarCard = false;
      // Nothing the rehearsal writes under the loader is announced: every live region of the app
      // (caption, tribute and solar cards, occulter badge, hypothesis banner, scale ribbon) is muted.
      const rhLive = [...document.querySelectorAll('#app [aria-live]')].map(n => [n, n.getAttribute('aria-live')]);
      try {
        for (const [n] of rhLive) n.setAttribute('aria-live', 'off');
        showCaptionSlice('When Stars Grow Dark: an interactive documentary on Gaia data.', 0);
        document.body.classList.add('has-ig');
        // The tribute card slides in from a hidden stage and back out, as in the film: the last frames of
        // its fade-in are already opaque while the stage still sits on a fractional slide offset, and its
        // fade-out draws the card translucent on that offset. Meanwhile the progress rail steps through
        // sub-pixel to wide fills (the first Story frames draw it under a pixel wide, which takes a
        // different, clipped draw than a wide fill).
        infographics.update({ key: 'tribute', u: 0.55, time: 50, edition: currentEdition });
        // The speed readout's warp glow (a blurred text shadow) compiled a 10 ms pipeline on the first
        // warp in Explore.
        el.telSpeed?.classList.add('is-warp');
        await framesFor(700, k => {
          el.railFill.style.transform = `scaleX(${RAIL_REHEARSAL_SCALES[k % RAIL_REHEARSAL_SCALES.length]})`;
          updateEarthPins(rehearsalPins(k), Math.min(1, 0.3 + k * 0.05), { hasCard: true });
        });
        infographics.hide();
        document.body.classList.remove('has-ig');
        el.telSpeed?.classList.remove('is-warp');
        showCaptionSlice('', 0);
        await framesFor(500, k => updateEarthPins(rehearsalPins(48 + k), Math.max(0.05, 0.8 - k * 0.06), { hasCard: true }));
        updateEarthPins([], 0);
        document.body.classList.add('has-ig');
        for (let w = 0; w < 7; w++) {
          infographics.update({ key: 'solar', u: w / 6, waypoint: w, time: 30, edition: currentEdition });
          await frame();
          await frame();
        }
        infographics.hide();
        document.body.classList.remove('has-ig');
        // Giants caliper (Explore, Cosmic Scale): its hard-stop centre tick and the shadowed labels took a
        // 90 ms GPU-process stall when the first giant opened.
        for (let k = 0; k < 3; k++) {
          updateGiantsRuler({
            span: '1,640 Sun widths', mid: '820', note: 'Caliper at true scale', credit: 'Rehearsal', pxW: 220 + k * 37,
            items: [
              { label: 'Sun', sub: '1', color: '#ffd27a' },
              { label: 'Giant', sub: '1,640', color: '#e06a6a', isHero: true },
              { label: 'Horizon 2r_s', sub: 'dashed', color: '#ffd28a', dashed: true }
            ]
          });
          await frame();
        }
        updateGiantsRuler(null);
        // Solar card in its Explore forms (a planet with orbit controls, a 1:1 giant, a galaxy neighbour):
        // its first show in Solar free flight compiled a shadow blur pipeline (16 ms at Earth).
        if (el.solarCard && el.solarCard.hidden) {
          const giantKey = SCALE_GIANTS_LIST.find(g => g.flyKey && g.flyKey.startsWith('GIANT_POS_'))?.flyKey;
          const cards = [['earth', true], [giantKey, false], ['M31', false]].filter(([k]) => k && resolveSolarInfo(k));
          rhSolarCard = true;
          for (const [k, isOrbit] of cards) { showSolarCard(k, { isOrbit }); await frame(); await frame(); }
          hideSolarCard();
          rhSolarCard = false;
        }
        if (caseObj && !caseObj.isContext) {
          rhCaseOpen = true;
          showCase(caseObj, { fromFilm: true });
          this.setMode('film', { inCase: true, fromFilm: true });
          drawLightCurve(caseObj, 0.5, null);
          await frame();
          drawLightCurve(caseObj, 0.52, null);
          await frame();
          await frame();
          hideCase();
          lastGetFluxAt = null;
          this.setMode('film');
          await frame();
          // The same case in its Explore look (opened from the list of stars): the full case panel draws its
          // own rounded gradient boxes, which compiled five pipelines (about 350 ms) on the first case.
          // The arrival veil fades over that panel from nearly opaque to clear, which is its own draw too.
          const veilBg = el.warpVeil.style.background;
          const veilKey = lastVeilKey;
          // A copy without the ZTF flag: opening the real case from the map loads the ZTF light curves (0.45 MB).
          showCase({ ...caseObj, hasZtfOverlay: false });
          this.setMode('case', { inCase: true });
          drawLightCurve(caseObj, 0.5, null);
          try {
            for (let k = 0; k < CASE_VEIL_REHEARSAL.length; k++) {
              setWarpVeilImpl(CASE_VEIL_REHEARSAL[k]);
              if (k === 2) drawLightCurve(caseObj, 0.52, null);
              await frame();
            }
            // The top-left size badge draws each of its SVG forms (gradient disc with a ring, dashed
            // unknown size, tiny star with a cross) with its own pipeline; the first case with a gradient
            // disc stalled the GPU process for about 145 ms.
            for (const v of SCALE_BADGE_REHEARSAL) { updateScaleRefBadge(v); await frame(); await frame(); }
            updateScaleRefBadge(caseObj);
            // A case with competing physical models adds the model dock with its pulsing glow (a wide
            // shadow blur, 18 ms pipeline on the first such case from the map).
            const dockCase = allStars.find(c => c && c !== caseObj && c.isShowcase && !c.isContext && !c.is_artefact
              && !String(c.stageType || '').startsWith('known-')
              && Array.isArray(c.competing_models) && c.competing_models.some(m => m.id && m.id !== 'artefact-epsl'));
            if (dockCase) {
              showCase({ ...dockCase, hasZtfOverlay: false });
              for (let k = 0; k < 4; k++) await frame();
            }
            // The Giants studio: the active rail dot glows through a box shadow on a scaled dot, which
            // takes a mask blur (a 9-13 ms pipeline on the first visit to the giants).
            showCase({ ...SCALE_GIANTS_LANDMARK });
            for (let k = 0; k < 4; k++) await frame();
          } finally {
            el.warpVeil.style.background = veilBg;
            lastVeilKey = veilKey;
          }
          hideCase();
          lastGetFluxAt = null;
          this.setMode('film');
          rhCaseOpen = false;
          await frame();
        }
        // Explore guide card, each of its three slides (stroked SVG icons and key caps), over the flight bar:
        // the first Explore frame drew them through a coverage-mask pipeline the film never used.
        if (eiEl && eiEl.hidden && el.freeBar) {
          const idx0 = eiIdx;
          const barHidden = el.freeBar.hidden;
          el.freeBar.hidden = false;
          eiEl.hidden = false;
          eiEl.classList.add('is-visible');
          try {
            for (let k = 0; k < EI_SLIDES.length; k++) { eiIdx = k; renderExploreIntro(); await frame(); await frame(); }
          } finally {
            eiIdx = idx0;
            renderExploreIntro();
            eiEl.classList.remove('is-visible');
            eiEl.hidden = true;
            el.freeBar.hidden = barHidden;
          }
        }
        // Compile button, progress and hover styles before the first interaction, under the loader or the opening.
        if (startGate?.hidden && !gatePresented) {
          const prepFill = gatePrepFill;
          const prepWidth = prepFill ? prepFill.style.width : '';
          const prepHidden = gatePrepWrap ? gatePrepWrap.hidden : true;
          const prepReady = gatePrepWrap ? gatePrepWrap.classList.contains('is-ready') : false;
          const hoverables = startGate.querySelectorAll('button');
          const extras = startGate.querySelectorAll('.gate-extras button[hidden]');
          // Shown by style alone. The opening decides whether these buttons are on offer.
          for (const b of extras) b.style.setProperty('display', 'inline-flex', 'important');
          const settle = async count => { for (let k = 0; k < count && !gatePresented; k++) await frame(); };
          if (gatePrepWrap) { gatePrepWrap.hidden = false; gatePrepWrap.classList.remove('is-ready'); }
          startGate.hidden = false;
          startGate.classList.add('is-visible');
          try {
            await settle(2);
            for (let k = 0; k < GATE_PREP_REHEARSAL_WIDTHS.length; k++) {
              if (gatePresented) break;
              if (prepFill) prepFill.style.width = GATE_PREP_REHEARSAL_WIDTHS[k];
              for (const b of hoverables) b.classList.toggle('rh-hover', k % 2 === 0);
              await settle(2);
            }
            // The toggles above never let the 0.18 s hover transition finish; the settled hover state is
            // a re-raster of its own (an 80 ms GPU-process stall in the Story click, as the transition ends).
            if (!gatePresented) {
              for (const b of hoverables) { b.style.transition = 'none'; b.classList.add('rh-hover'); }
              await settle(3);
              for (const b of hoverables) b.classList.remove('rh-hover');
              await settle(3);
            }
          } finally {
            for (const b of hoverables) { b.classList.remove('rh-hover'); b.style.transition = ''; }
            for (const b of extras) b.style.removeProperty('display');
            // The bar goes back to the real progress, which may have moved on meanwhile.
            if (lastPrep) showStartPrep(...lastPrep);
            else {
              if (prepFill) prepFill.style.width = prepWidth;
              if (gatePrepWrap) { gatePrepWrap.hidden = prepHidden; gatePrepWrap.classList.toggle('is-ready', prepReady); }
            }
            if (!gatePresented) {
              startGate.classList.remove('is-visible');
              startGate.hidden = true;
            }
          }
        }
        rehearsalState = 'complete';
      } catch {
        // Keep the film usable if a browser refuses a warm-up step. The
        // end-to-end checks explicitly verify completion on supported devices.
        rehearsalState = 'incomplete';
      }
      // A rehearsal step that threw leaves nothing behind the gate.
      el.telSpeed?.classList.remove('is-warp');
      updateGiantsRuler(null);
      if (rhSolarCard) hideSolarCard();
      if (rhCaseOpen) { hideCase(); lastGetFluxAt = null; this.setMode('film'); }
      infographics.hide();
      showCaptionSlice('', 0);
      for (const [n, v] of rhLive) n.setAttribute('aria-live', v);
      updateEarthPins([], 0);
      el.railFill.style.transform = railScale;
      document.body.classList.remove('has-ig', 'ui-rehearsal');
      uiRehearsal = false;
    },
    get rehearsalState() { return rehearsalState; },
    showStartGate(sound) {
      if (!startGate) return;
      gatePresented = true;
      startGate.removeAttribute('inert');
      gatePrepWrap?.setAttribute('aria-live', 'polite');
      if (typeof sound === 'boolean') {
        gateSoundOn = sound;
        syncGateSoundBtn();
      }
      app.setAttribute('inert', '');
      startGate.hidden = false;
      document.body.classList.add('has-gate');
      requestAnimationFrame(() => {
        if (startGate.hidden) return;
        startGate.classList.add('is-visible');
        startGate.focus({ preventScroll: true });
      });
    },
    closeAudioPopover() { setAudioPopover(false); },
    isAudioPopoverOpen() { return !!(audioPopover && !audioPopover.hidden); },
    syncAudioUi,
    freeCentre, toggleStars(focus = true) { if (starsOpen) setStarsOpen(false, focus); else openStars(); },
    openStars, starsAt, showStarKind,
    setFreeDomain,
    setActiveFreeStop,
    setWarpLegendVisible(visible) {
      // Called every frame: writing the same hidden value still restyles the legend.
      if (el.warpLegend && el.warpLegend.hidden !== !visible) el.warpLegend.hidden = !visible;
    },
    setDocEdition: applyEditionUi,
    shiftTimeline: storyRail.shift,
    setWarpVeil: setWarpVeilImpl,
    setMode(mode, { inCase = false, fromFilm = false } = {}) {
      endLastWords();
      evidence.close();
      document.body.classList.toggle('in-case', inCase);
      document.body.classList.toggle('from-film', !!(inCase && fromFilm));
      document.body.classList.toggle('in-free', mode === 'free');
      lastModeState = { mode, inCase, fromFilm };
      syncModeButtons();
      if (mode === 'film') starsOpen = false;
      placeStars();
      if (mode !== 'free') { markers.hide(); destinations.close(); starIndex.close(); }
      if (mode === 'free') resetFreeIdle();
      else {
        document.body.classList.remove('free-idle');
        if (freeIdleTimer) { clearTimeout(freeIdleTimer); freeIdleTimer = null; }
      }
      hideNebulaCard();
      if (mode !== 'free') hideSolarCard();
      if (mode !== 'free') document.body.classList.remove('has-mission-tray');

      if (!uiRehearsal) hideExploreIntro(false);
      showModeLesson(mode);
      el.freeBar.hidden = mode !== 'free';
      document.body.classList.toggle('has-mission-tray', !!(mode === 'free' && el.missionTray && !el.missionTray.hidden));
      el.transport.hidden = mode === 'free' || (inCase && !fromFilm);
      if (el.transport.hidden) cancelSeek();
      if (mode !== 'film' && !inCase) {
        infographics.hide();
        document.body.classList.remove('has-ig');
        el.chapterCard.classList.remove('is-visible');
      }
    },
    enableExploreTips: guide.activate,
    showFlightLesson: guide.arrive,
    // At a star and at the last card the visitor moves freely, so the flight asks nobody.
    /** The first flight is under way, also while the page belongs to the visitor at a star. */
    get practising() { return guide.practice.active; },
    get flightPractice() { return guide.practice.active && !guide.practice.loose ? guide.practice : null; },
    practiseFlight(...how) { if (document.body.classList.contains('film-ends')) { endLastWords(); showCaptionSlice('', 0); callbacks.onFlightVoice?.(null); } return guide.practise(...how); },
    get flightAsks() { return guide.asking; },
    dismissHint: guide.dismiss,
    showExploreIntro,
    hideExploreIntro,
    isExploreIntroOpen,
    setFreeMul(mul) {
      setText(el.freeMul, mul === 1 ? 'Auto' : `${Number(mul.toFixed(2))}×`);
    },
    updateTimeline({ time, paused, act, cue, cueProgress = 0, infographic, stars, edition }) {
      if (edition && edition !== currentEdition) applyEditionUi(edition);
      el.btnPlay.classList.toggle('is-paused', paused);
      const action = paused ? 'Play' : 'Pause';
      if (el.btnPlay.getAttribute('aria-label') !== action) el.btnPlay.setAttribute('aria-label', action);
      if (!uiRehearsal) storyRail.update(time);

      if (act && act.id !== activeActId) {
        activeActId = act.id;
        el.chapterKicker.textContent = act.kicker;
        el.chapterTitle.textContent = act.title;
        el.chapterLead.textContent = (currentEdition === 'story' && act.leadStory) ? act.leadStory : act.lead;
        for (const ch of el.actNav.querySelectorAll('.act-chip')) {
          const on = ch.dataset.act === act.id;
          if (on) ch.setAttribute('aria-current', 'step');
          else ch.removeAttribute('aria-current');
          ch.classList.toggle('is-active', on);
          if (on && window.innerWidth <= 900 && el.actNav) {
            const left = Math.max(0, ch.offsetLeft - (el.actNav.clientWidth - ch.offsetWidth) * 0.5);
            el.actNav.scrollTo({ left, behavior: 'auto' });
          }
        }
      }
      const showTitle = act && time >= (act.showTitleFrom ?? act.start) && time <= (act.showTitleTo ?? act.start + 9);
      el.chapterCard.classList.toggle('is-visible', !!showTitle);

      if (uiRehearsal) {
        // rehearseUi owns the caption while the loader is up
      } else if (cue) {
        activeCueId = cue.id;
        if (cue.id === SOLAR_LINE) showCaptionSlice(solarCaption(solarElapsed(time)));
        else if (cue.id === OUTWARD_LINE) showCaptionSlice(outwardCaption((time - OUTWARD_START) / OUTWARD_RATE));
        else showCaptionSlice(cue.subtitle || cue.text || '', cueProgress);
      } else {
        activeCueId = null;
        showCaptionSlice('', 0);
      }

      if (uiRehearsal) {
        // rehearseUi owns the infographic panel while the loader is up
      } else if (infographic) {
        infographics.update({ ...infographic, stars, time, edition: currentEdition });
        document.body.classList.add('has-ig');
      } else {
        infographics.hide();
        document.body.classList.remove('has-ig');
      }
      if (audioPopover && !audioPopover.hidden && apStemLabel) {
        const mix = callbacks.onGetAudioMix?.();
        if (mix) {
          apStemLabel.textContent = mix.enabled ? 'Settings saved automatically' : 'Sound muted · Press M to listen';
        }
      }
    },
    updateTelemetry({ speedKmS, distKm, distLabel, starLabel, snap = false, hideSpeed=false, hidden = false }) {
      const panel = el.telSpeed.closest('.telemetry');
      if (panel && panel.hidden !== hidden) panel.hidden = hidden;
      if (hidden) return;
      if(el.telSpeed.parentElement.hidden!==hideSpeed)el.telSpeed.parentElement.hidden=hideSpeed;
      if (typeof speedKmS === 'number') {
        if (snap || speedKmS < 1e-3 || lastSpeed > speedKmS * 500 + 1e9) lastSpeed = speedKmS;
        else lastSpeed += (speedKmS - lastSpeed) * 0.22;
        setText(el.telSpeed, formatSpeed(lastSpeed));
        // rehearseUi owns the warp glow while the loader is up
        if (!uiRehearsal) el.telSpeed.classList.toggle('is-warp', lastSpeed > KM_PER_SEC_C * 0.5);
      }
      if (distLabel !== undefined) setText(el.telDistLbl, TELEMETRY_LABELS[distLabel] || distLabel);
      if (distKm !== undefined) setText(el.telDist, typeof distKm === 'string' ? distKm : formatDistance(distKm));
      if (starLabel !== undefined) setText(el.telStars, starLabel);
    },
    setCaptionsEnabled,
    /** The star that was just opened stands alone (true), then everything said about it fades in (false). */
    setStarFirst(on) {
      const { classList } = document.body;
      clearTimeout(starToldTimer);
      classList.toggle('star-first', !!on);
      classList.toggle('star-told', !on);
      if (!on) starToldTimer = setTimeout(() => classList.remove('star-told'), 600);
    },
    /** The film ends in the open sky. The caption of its last sentence stands there while it is spoken. */
    lastWords({ subtitle, start, end }) {
      endLastWords();
      document.body.classList.add('film-ends');
      const long = 1000 * (end - start);
      let last = performance.now(), gone = 0;
      (function show() {
        // The voice rests in a hidden tab, and so does its caption.
        const now = performance.now(); if (!document.hidden) gone += Math.min(now - last, 400); last = now;
        if (gone > long + 200) { endLastWords(); showCaptionSlice('', 0); return; }
        showCaptionSlice(subtitle, gone / long);
        lastWordsTimer = setTimeout(show, 100);
      })();
    },
    setCaseSubtitle(text, progress = 0) {
      endLastWords();
      showCaptionSlice(text || '', progress);
    },
    setPhasePlayLabel,
    setPhaseTrackState,
    closeStartGate,
    setLcZoom,
    showCase,
    hideCase,
    showNebulaCard,
    updateNebulaNote,
    hideNebulaCard,
    isNebulaCardOpen: () => !!(el.nebulaCard && !el.nebulaCard.hidden),
    showSolarCard,
    updateSolarImage,
    showVisit,
    setFilmWords,
    hideSolarCard,
    updateMoonLight,
    // The map of a neighbour galaxy has arrived or failed. An open card and an open reading change with it.
    renewNeighbour(id) { updateSolarImage(id, callbacks.pictureState?.(id)); evidence.renew(id); },
    isSolarCardOpen: () => !!(el.solarCard && !el.solarCard.hidden),
    setSolarOrbitPaused,
    setAlphaCenFocus,
    setAlphaOrbitsPaused,
    setNearStar,
    syncCentreView: state => { centreView.sync(state); syncCentreScale(state); },
    markMissionVisited,
    hasScaleReading: () => evidence.hasScale(),
    openScaleReading: button => evidence.openScale(button),
    setScaleRibbon(info, { visible = true } = {}) {
      if (!el.scaleRibbon) return;
      const hideSight = !info?.row;
      if (el.skySight.hidden !== hideSight) el.skySight.hidden = hideSight;
      if (!info) {
        if (lastRibbonKey !== '') {
          lastRibbonKey = '';
          evidence.setScale(null, '', null);
        }
        if (!el.scaleRibbon.hidden) el.scaleRibbon.hidden = true;
        return;
      }
      const key = `${visible}|${info.id}|${info.scale}|${info.note || ''}`;
      if (key !== lastRibbonKey) {
        lastRibbonKey = key;
        evidence.setScale(info.id||activeFreeStopKey,info.scale,info.row);
        if (visible) el.scaleRibbon.innerHTML = `<b>${escHtml(info.scale)}</b><span>${escHtml(info.note || '')}</span>`;
      }
      if (visible) {
        if (el.scaleRibbon.hidden) el.scaleRibbon.hidden = false;
      } else if (!el.scaleRibbon.hidden) {
        el.scaleRibbon.hidden = true;
      }
    },
    updateMwBeacon(info) {
      const b = el.mwBeacon;
      if (!b) return;
      if (!info) { if (!b.hidden) b.hidden = true; homeTarget = null; return; }
      // Keep the icon and label mounted as the distance changes in flight.
      if (!beaconDistance) {
        b.innerHTML = '<i aria-hidden="true"></i><span>Milky Way</span><small><span class="mw-ret">&#8617;</span></small>';
        beaconDistance = document.createTextNode('');
        b.lastElementChild.prepend(beaconDistance);
        const sizes = new ResizeObserver(measureHome);
        for (const node of [document.documentElement, document.querySelector('.topbar'), el.scaleRibbon, el.freeBar, $('qRow'), b, ...homeCards]) {
          sizes.observe(node);
        }
        // A card can slide without changing its size.
        for (const card of homeCards) card.addEventListener('transitionend', measureHome);
      }
      homeTarget = info;
      setText(beaconDistance, (info.distText || '') + ' ');
      b.classList.toggle('is-edge', !info.onScreen);
      if (b.hidden) b.hidden = false;
      positionHome();
    },
    flashScreenshot(filename, note = 'Screenshot saved') {
      if (el.shotFlash && filename) {
        el.shotFlash.hidden = false;
        el.shotFlash.classList.remove('is-pop');
        void el.shotFlash.offsetWidth;
        el.shotFlash.classList.add('is-pop');
        clearTimeout(el.shotFlash._t);
        el.shotFlash._t = setTimeout(() => { el.shotFlash.hidden = true; }, 280);
      }
      if (el.shotToast) {
        el.shotToast.textContent = note;
        el.shotToast.title = filename || '';
        el.shotToast.hidden = false;
        clearTimeout(el.shotToast._t);
        el.shotToast._t = setTimeout(() => { el.shotToast.hidden = true; }, 2600);
      }
    },
    setModelOverrideState(modelId, opts = {}) {
      // For and against belong to a chosen model. The note of a fault in the measurement stays.
      if (activeModelOverride && !modelId && el.caseHypCard) el.caseHypCard.hidden = true;
      // A star that opens on a cause of its report shows the words for it at once.
      if (modelId && currentCase?.plain_en) tellCause?.(currentCase.competing_models?.find(m => m.id === modelId));
      activeModelOverride = modelId || null;
      curveTools.setModel(activeModelOverride);
      const isFilm = opts.fromFilm !== undefined ? !!opts.fromFilm : document.body.classList.contains('from-film');
      if (el.caseHypBtns) {
        for (const b of el.caseHypBtns.querySelectorAll('.hyp-btn')) {
          b.classList.toggle('is-active', (b.dataset.model || '') === (activeModelOverride || ''));
        }
      }
      if (el.morphDockBtns) {
        const mdList = [...el.morphDockBtns.querySelectorAll('.md-btn')];
        mdList.forEach((b, idx) => {
          const isAct = (b.dataset.model || '') === (activeModelOverride || '');
          b.classList.toggle('is-active', isAct);
          b.classList.toggle('is-primary-hint', !activeModelOverride && idx === 1);
          b.setAttribute('aria-pressed', String(isAct));
        });
      }
      if (currentCase) {
        el.caseStageLabel.textContent = oddity ? oddity.label : activeModelOverride
          ? `Illustrative hypothesis · ${causeName(currentCase, activeModelOverride)}`
          : (STAGE_LABELS[currentCase.stageType] || currentCase.stageLabel);
        syncCaseClass();
        updateOcculterOverlay(currentCase, isFilm);
        updateCaseStarFilterVisibility(isFilm);
      }
    },
    showDataState,
    refreshActiveCaseLc() {
      starIndex.refresh?.();
      markers.refreshCurve?.();
      if (!currentCase || currentCase.isContext) return;
      const real = resolveLc(currentCase);
      if(!uiRehearsal&&!document.body.classList.contains('from-film')){
        curveTools.setCase(currentCase,real,{refresh:true});
        curveTools.setModel(activeModelOverride);
      }
      if (el.caseMetric && currentCase.headlineMetric) el.caseMetric.textContent = currentCase.headlineMetric;
      if (!oddity && el.caseMetricUnit && currentCase.headlineUnit) el.caseMetricUnit.textContent = currentCase.headlineUnit;
      // The first sentence quotes the same percentage.
      if (!document.body.classList.contains('from-film')) el.caseIntro.textContent = evidence.starIntro(currentCase);
      renderCaseBadges(currentCase);
      syncCaseClass();
      renderDataPane(currentCase, real);
      updateOcculterOverlay(currentCase, document.body.classList.contains('from-film'));
      if (real && real.t_day?.length > 0 && el.btnLcZoom) el.btnLcZoom.hidden = false;
      updateLcCaption(currentCase, real);
      drawLightCurve(currentCase, lastLcPhase, lastGetFluxAt);
    },
    get oddity() { return oddity; },
    updateLightCurve(caseObj, phase, getFluxAt) {
      if (!lcScrubbing && !oddity) el.phaseSlider.value = String(phase);
      drawLightCurve(caseObj, phase, getFluxAt);
    },
    setCaseRateNote(note) {
      const next = note ? String(note) : '';
      if (next === caseRateNote) return;
      caseRateNote = next;
      if (currentCase) updateLcCaption(currentCase, resolveLc(currentCase));
    },
    updatePins,
    /** Another name may still appear in the sky. */
    get namesComing() { return storyNames.coming || stories.length > 0 && markers.moved; },
    storyTold: storyWalk.told,
    /** Every picture: whether a flight is under way, and its seconds. */
    storyFlight: storyWalk.flight,
    get playingStories() { return storyWalk.playing; },
    /** "Star stories": the first star, or the one where the visitor stopped. */
    startStories: storyWalk.start,
    storyCount: stories.length,
    pointAtStar:markers.pointAtStar,
    coversCaption:markers.coversCaption,
    openFilmStars:()=>starIndex.open('story'),
    setSurveyState(on) {
      const button=$('btnFreeSurvey');
      button.classList.toggle('is-on',on);
      button.setAttribute('aria-pressed',String(on));
      $('surveyLegend').hidden=!on||activeFreeDomain!=='cosmic';
    },
    // The place or body that the open card describes
    get solarCardKey() { return activeSolarKey; },
    get exploreLabels() {
      return freeLabelsVisible &&
        !document.body.classList.contains('hud-hidden') && !document.body.classList.contains('cinema-view');
    },
    dismissMarker: () => markers.dismiss(true),
    filmLayout,studyLayout,openArea,
    updateEarthPins(pins, fade, opts) {
      if (uiRehearsal) return; // rehearseUi owns the Earth pins while the loader is up
      updateEarthPins(pins, fade, opts);
    },
    updateSolarPins,
    updateGiantsRuler,
    getLcWindow(caseObj) {
      const real = resolveLc(caseObj);
      if (real && Array.isArray(real.t_day) && real.t_day.length > 0) return getLcWindow(caseObj, real);
      return [1660, 3675];
    },
    get isRehearsing(){return uiRehearsal},
    get isLcZoomed() { return lcZoomed; },
    get isComparing(){return curveTools.isComparing},
    pinnedVisit:curveTools.pinnedVisit,
    get isSonifying(){return curveTools.isPlaying},
    sonificationPhase:curveTools.readPhase,
    stopSonification:curveTools.stop,
    get showAllMissions() { return showAllMissions; },
    get currentCase() { return currentCase; }
  };
}

// The visible ruler, touch gestures and keyboard use the clock of the film.
export function createStoryTransport(el, narration, onSeek) {
  const { seek, clockNow, clockEnd, railFill, railTicks, actNav } = el;
  const doc = seek.ownerDocument;
  let story, end, marks, position = 0, film = 0;
  let lastFill = '', lastQuarter = -1, lastLabel = '';
  const bounded = seconds => Math.max(0, Math.min(end, seconds));
  const stamp = seconds => formatClock(seconds >= end ? Math.round(end) : seconds + 1e-8);
  const title = seconds => marks.findLast(mark => mark.start <= seconds)?.title || '';
  const hint = seconds => stamp(seconds) + ' · ' + title(seconds);

  let sliding = false;
  function paint(seconds, exact = false) {
    const now = stamp(seconds);
    if (clockNow.textContent !== now) clockNow.textContent = now;
    const fill = (seconds / end).toFixed(4);
    if (fill !== lastFill) {
      lastFill = fill;
      railFill.style.transform = 'scaleX(' + fill + ')';
      railTicks.style.setProperty('--at', Number(fill) * 100 + '%');
    }
    // A focused slider follows playback too. Limit numeric writes to four
    // per second, except at chapter changes or on deliberate input. Only
    // a change in the displayed second or chapter updates the spoken label.
    const quarter = Math.floor(seconds * 4);
    const label = now + ' of ' + clockEnd.textContent + ' · ' + title(seconds);
    if (exact || quarter !== lastQuarter || label !== lastLabel) {
      lastQuarter = quarter;
      seek.value = String(seconds);
    }
    if (lastLabel !== label) {
      lastLabel = label;
      seek.setAttribute('aria-valuetext', label);
    }
  }

  function commit(seconds) {
    if (!Number.isFinite(seconds)) return;
    const target = bounded(seconds);
    film = target;
    position = target;
    paint(target, true);
    onSeek(film);
  }
  const cancel = bindStorySeek(el, narration.acts, () => position, commit, {
    title,
    preview(seconds) { sliding = true; paint(seconds, true); },
    restore() { sliding = false; paint(position, true); }
  });

  function edition(name) {
    if (story === (name !== 'deep')) return;
    cancel();
    story = name !== 'deep';
    end = narration.duration || 270;
    seek.max = String(end);
    seek.step = 'any';
    clockEnd.textContent = stamp(end);
    clockEnd.title = story ? 'Story length at normal speed' : 'Deep Dive timeline';
    marks = narration.acts.map(act => ({
      start: act.start, title: act.num + ' ' + act.short
    }));
    railTicks.replaceChildren();
    for (const mark of marks) {
      if (!mark.start) continue;
      const tick = doc.createElement('span');
      tick.className = 'rail-tick';
      tick.style.left = (mark.start / end) * 100 + '%';
      tick.title = hint(mark.start);
      railTicks.appendChild(tick);
    }
    for (const chip of actNav.children) {
      const act = narration.acts.find(item => item.id === chip.dataset.act);
      chip.title = hint(act.start);
    }
    position = film;
    paint(position, true);
    clockEnd.hidden = true;
    clockNow.title = 'Drag to seek';
    seek.disabled = false;
  }

  actNav.replaceChildren();
  for (const act of narration.acts) {
    const chip = doc.createElement('button');
    chip.type = 'button';
    chip.className = 'act-chip';
    chip.dataset.act = act.id;
    const number = doc.createElement('b');
    number.textContent = act.num;
    chip.append(number, act.short);
    chip.addEventListener('click', () => onSeek(act.start));
    actNav.appendChild(chip);
  }
  edition('story');
  seek.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let target;
    switch (event.key) {
      case 'ArrowLeft': case 'ArrowDown': target = position - 0.05; break;
      case 'ArrowRight': case 'ArrowUp': target = position + 0.05; break;
      case 'PageDown': target = position - 5; break;
      case 'PageUp': target = position + 5; break;
      case 'Home': target = 0; break;
      case 'End': target = end; break;
      default: return;
    }
    event.preventDefault();
    cancel();
    commit(target);
  });
  // A focus change from a pointer must not pull the native thumb back.
  let pointer = false;
  seek.addEventListener('pointerdown', () => {
    pointer = true;
    setTimeout(() => { pointer = false; }, 0);
  }, { passive: true });
  seek.addEventListener('focus', () => { if (!pointer) paint(position, true); });
  return {
    cancel, edition,
    update(time) {
      film = time;
      position = bounded(time);
      if (!sliding) paint(position);
    },
    shift(time, delta) { return bounded(time + delta); }
  };
}

// Pointer, keyboard and assistive input share one clock and one track.
// Only a release seeks. During a drag the running film keeps its own time.
export function bindStorySeek({ seek, clockNow, railFill, railTicks, actNav, transport }, acts, getTime, onSeek, readout) {
  const doc = seek.ownerDocument, view = doc.defaultView;
  let drag, chapter;
  const bound = x => Math.min(1, Math.max(0, x));

  function preview(time) {
    const act = readout ? null : acts.findLast(item => time >= item.start);
    const title = readout ? readout.title(time) : act ? act.num + ' ' + act.short : '';
    if (!chapter) {
      chapter = doc.createElement('span');
      chapter.className = 'seek-chapter';
      chapter.setAttribute('aria-hidden', 'true');
      transport.append(chapter);
    }
    if (chapter.textContent !== title) chapter.textContent = title;
    transport.classList.add('seeking');
    if (readout) readout.preview(time);
    else {
      clockNow.textContent = formatClock(time);
      railFill.style.transform = 'scaleX(' + time / drag.duration + ')';
      railTicks.style.setProperty('--at', time / drag.duration * 100 + '%');
    }
    seek.value = String(time);
  }

  function cancel() {
    if (!drag) return;
    const { id, listeners, owner } = drag;
    drag = null;
    listeners.abort();
    transport.classList.remove('seeking');
    if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id);
    const now = getTime();
    if (readout) readout.restore();
    else {
      clockNow.textContent = formatClock(now);
      railFill.style.transform = 'scaleX(' + now / Number(seek.max) + ')';
      railTicks.style.setProperty('--at', now / Number(seek.max) * 100 + '%');
    }
    seek.value = String(now);
  }

  function move(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < drag.threshold) return;
    drag.moved = true;
    if (drag.relative) {
      // Dragging the clock or grabbing the playhead preserves its time
      // beneath a broad fingertip. Both ends are still reachable.
      const right = dx > 0;
      const span = right ? drag.right - drag.x : drag.x - drag.left;
      const fraction = bound(Math.abs(dx) / Math.max(1, span));
      const distance = right ? drag.duration - drag.origin : -drag.origin;
      drag.target = drag.origin + fraction * distance;
    } else {
      drag.target = bound((event.clientX - drag.left) / drag.width) * drag.duration;
    }
    preview(drag.target);
  }

  seek.addEventListener('input', () => { if (!drag) onSeek(Number(seek.value)); });
  function begin(event) {
    if (!event.isPrimary || drag || seek.disabled || event.button > 0) return;
    const owner = event.currentTarget;
    const clock = owner === clockNow;
    const rail = seek.getBoundingClientRect();
    if (!rail.width) return;
    const duration = Number(seek.max), now = getTime(), x = event.clientX;
    const tap = bound((x - rail.left) / rail.width) * duration;
    const touch = event.pointerType === 'touch';
    const nearThumb = Math.abs(tap - now) * rail.width / duration <= (touch ? 9 : 3);
    const limits = clock ? actNav.getBoundingClientRect() : rail;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    event.preventDefault();
    if (!touch) seek.focus?.({ preventScroll: true });
    owner.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, owner, listeners, duration, x, clock,
      left: limits.left, right: limits.right, width: rail.width,
      relative: clock || nearThumb, threshold: touch ? 4 : 1,
      origin: now, target: clock ? now : tap };
    owner.addEventListener('pointermove', move, options);
    owner.addEventListener('pointerup', end => {
      if (!drag || end.pointerId !== drag.id) return;
      move(end);
      const { target, moved } = drag;
      cancel();
      if (clock && !moved) { seek.focus?.({ preventScroll: true }); return; }
      seek.value = String(target);
      onSeek(target);
    }, options);
    const interrupted = e => { if (drag && e.pointerId === drag.id) cancel(); };
    owner.addEventListener('pointercancel', interrupted, options);
    owner.addEventListener('lostpointercapture', interrupted, options);
    view.addEventListener('resize', cancel, options);
    view.addEventListener('blur', cancel, options);
    doc.addEventListener('visibilitychange', cancel, options);
    doc.addEventListener('keydown', cancel, options);
  }
  for (const control of [clockNow, seek]) {
    control.addEventListener('pointerdown', begin);
    control.addEventListener('touchstart', event => {
      if (drag && event.cancelable) event.preventDefault();
    }, { passive: false });
  }
  return cancel;
}
