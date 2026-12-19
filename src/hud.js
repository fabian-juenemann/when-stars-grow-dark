// HUD, Interactive Retina Light-Curve Canvas, Star Map Dock, Case Inspector Drawer,
// Projected 3D Star Pins, Methods Dialog, and Transport Controls.

import { SITE, FEATURES, KM_PER_SEC_C, formatClock, formatDistance, formatSpeed, formatGaiaDate, fmtInt } from './config.js';
import { createInfographics } from './infographics.js';
import { createHrDiagram } from './hr-diagram.js';
import { buildMethodsChartsHtml } from './methods-charts.js';
import { ESA_CONTEXT, SUN_LANDMARK, ALPHA_CEN_LANDMARK } from './esa-context.js';
import { ESA_MEMBERS } from './esa-tribute.js';
import { DEEP_SKY_NEBULAE } from './scene-nebulae.js';
import { SOLAR_INFO, SOLAR_PLANET_ORDER, COSMIC_CARD_ORDER, COSMIC_CARD_SET } from './solar-info.js';
import { SCALE_GIANTS_LIST, SCALE_GIANTS_LANDMARK } from './stage-scale-giants.js';
import {
  FILTER_BY_KEY, OBSERVATIONAL_DIP_STAGES, STAGE_LABELS, MODEL_LABELS,
  COLOUR_BADGE_META, ARTEFACT_MECH_LABELS, ZTF_STATUS_LABELS, gaiaDayToUtc, GUIDED_TOUR_10
} from './pk1895-data.js';
import { estimateStarPhysics, setGlobalStarFilter, getGlobalStarFilter } from './star-assets.js';

function escHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function createHud({
  narration,
  cases,
  shortlist = [],
  methods,
  manifest,
  lightcurves = null,
  ztfOverlays = null,
  getLightcurve = null,
  ensureZtfLightcurves = null,
  callbacks
}) {
  const allStars = [...cases, ...shortlist];
  const $ = id => document.getElementById(id);

  const el = {
    loader: $('loader'),
    loaderFill: $('loaderFill'),
    loaderMsg: $('loaderMsg'),
    loaderPct: $('loaderPct'),
    warpVeil: $('warpVeil'),
    starPins: $('starPins'),
    earthPins: $('earthPins'),
    starHoverTip: $('starHoverTip'),
    dataBadge: $('dataBadge'),
    modeFilm: $('modeFilm'),
    modeDeep: $('modeDeep'),
    modeMap: $('modeMap'),
    modeFree: $('modeFree'),
    telSpeed: $('telSpeed'),
    telDistLbl: $('telDistLbl'),
    telDist: $('telDist'),
    telStars: $('telStars'),
    btnCc: $('btnCc'),
    btnSound: $('btnSound'),
    btnMethods: $('btnMethods'),
    btnFull: $('btnFull'),
    chapterCard: $('chapterCard'),
    chapterKicker: $('chapterKicker'),
    chapterTitle: $('chapterTitle'),
    chapterLead: $('chapterLead'),
    infoStage: $('infoStage'),
    mapDock: $('mapDock'),
    mapCount: $('mapCount'),
    btnCollapseDock: $('btnCollapseDock'),
    btnExpandDock: $('btnExpandDock'),
    dockExpandLabel: $('dockExpandLabel'),
    btnDockFilters: $('btnDockFilters'),
    dockMore: $('dockMore'),
    filterPills: $('filterPills'),
    filterPillsExtra: $('filterPillsExtra'),
    mapFilterNote: $('mapFilterNote'),
    themePills: $('themePills'),
    hlCountPill: $('hlCountPill'),
    caseSearch: $('caseSearch'),
    caseList: $('caseList'),
    btnResetMap: $('btnResetMap'),
    btnTopMap: $('btnTopMap'),
    btnEdgeMap: $('btnEdgeMap'),
    btnFocusSun: $('btnFocusSun'),
    btnHrToggle: $('btnHrToggle'),
    btnContextToggle: $('btnContextToggle'),
    btnWarpToggle: $('btnWarpToggle'),
    warpLegend: $('warpLegend'),
    solarPins: $('solarPins'),
    ctxStrip: $('ctxStrip'),
    ctxBhAll: $('ctxBhAll'),
    mapListHint: $('mapListHint'),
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
    acWorlds: $('acWorlds'),
    giantsWrap: $('giantsWrap'),
    giantsTierRow: $('giantsTierRow'),
    giantsPillRow: $('giantsPillRow'),
    giantsSelect: $('giantsSelect'),
    giantsRail: $('giantsRail'),
    giantsCounter: $('giantsCounter'),
    btnGiantPrev: $('btnGiantPrev'),
    btnGiantNext: $('btnGiantNext'),
    giantsRuler: $('giantsRuler'),
    giantsCard: $('giantsCard'),
    starFilterBar: $('starFilterBar'),
    solStarFilter: $('solStarFilter'),
    btnFreeAlphaCen: $('btnFreeAlphaCen'),
    btnFreeMilkyWay: $('btnFreeMilkyWay'),
    caseTestsWrap: $('caseTestsWrap'),
    caseStatsAcc: $('caseStatsAcc'),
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
    mwBeacon: $('mwBeacon'),
    shotFlash: $('shotFlash'),
    shotToast: $('shotToast'),
    mapGuideToast: $('mapGuideToast'),
    btnToastTour: $('btnToastTour'),
    btnToastClose: $('btnToastClose'),
    btnStartTour: $('btnStartTour'),
    chkCtx3d: $('chkCtx3d'),
    tourBar: $('tourBar'),
    tourBarStep: $('tourBarStep'),
    tourBarHint: $('tourBarHint'),
    btnTourNext: $('btnTourNext'),
    btnTourExit: $('btnTourExit'),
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
    nebCredit: $('nebCredit'),
    btnNebPrev: $('btnNebPrev'),
    btnNebNext: $('btnNebNext'),
    solarCard: $('solarCard'),
    btnSolClose: $('btnSolClose'),
    solBadge: $('solBadge'),
    btnSolParent: $('btnSolParent'),
    solTitle: $('solTitle'),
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
    pngImg: $('pngImg'),
    pngNote: $('pngNote'),
    btnClosePng: $('btnClosePng')
  };

  const infographics = createInfographics(el.infoStage);
  const availableFigs = new Set(manifest?.availableFigs || []);
  let currentCase = null;
  let currentCaseIdx = -1;
  let activeActId = null;
  let activeCueId = null;
  let pinNodes = new Map();
  let ctxPinNodes = new Map();
  let earthPinNodes = new Map();
  let earthLeaderSvg = null;
  let earthLeaderLines = new Map();
  let earthLeaderDots = new Map();
  let sunPin = null;
  let alphaCenPin = null;
  let lastSpeed = 0;
  let activeLayerFilter = 'default426';
  let activeThemeFilter = 'all';
  let listRenderLimit = 120;
  let lcZoomed = false;
  let caseRateNote = '';
  let ztfOverlayOn = false;
  let activeDrawerTab = 'story';
  let activeModelOverride = null;
  let activeTourIdx = -1; // -1 = not in guided tour; 0..GUIDED_TOUR_10.length-1
  let mapToastDismissed = false;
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

  // Data badge status
  if (manifest?.mode === 'public-pk1895' || manifest?.mode === 'public-v1.0.0') {
    el.dataBadge.textContent = 'PUBLIC · v1.0.0';
    el.dataBadge.classList.add('is-release');
  } else if (manifest?.mode === 'blinded-ready') {
    el.dataBadge.textContent = 'BLINDED · v1.0.0';
    el.dataBadge.classList.add('is-release');
  } else if (manifest?.hasReleaseCatalog) {
    el.dataBadge.textContent = 'RELEASE v1.0.0';
    el.dataBadge.classList.add('is-release');
  } else {
    el.dataBadge.textContent = 'PREVIEW DATA';
  }
  if (el.hlCountPill) el.hlCountPill.textContent = String(cases.length);

  // Timeline setup
  const duration = narration.duration || 270;
  el.seek.max = String(duration);
  el.clockEnd.textContent = formatClock(duration);
  el.railTicks.innerHTML = '';
  el.actNav.innerHTML = '';
  for (const act of narration.acts) {
    if (act.start > 0) {
      const tick = document.createElement('span');
      tick.className = 'rail-tick';
      tick.style.left = `${(act.start / duration) * 100}%`;
      el.railTicks.appendChild(tick);
    }
    const chip = document.createElement('button');
    chip.className = 'act-chip';
    chip.dataset.act = act.id;
    chip.innerHTML = `<b>${act.num}</b>${act.short}`;
    chip.addEventListener('click', () => callbacks.onSeek(act.start + 0.05));
    el.actNav.appendChild(chip);
  }

  // Populate Free-Flight quick stops with a dedicated Cosmos | Solar System domain switch
  const FREE_DOMAINS = {
    cosmic: [
      { key: 'observable', label: 'Universe' },
      { key: 'web', label: 'Cosmic Web' },
      { key: 'virgo', label: 'Virgo Cluster' },
      { key: 'local_group', label: 'Local Group' },
      { key: 'lmc', label: 'LMC & SMC' },
      { key: 'galaxy', label: 'Milky Way' },
      { key: 'sun_gal', label: 'Sun (Galaxy)' },
      { key: 'alpha_cen', label: 'α Cen ↗' },
      { key: 'giants', label: 'Giants 20 ↗' },
      { key: 'sgr_a', label: 'Sgr A*' }
    ],
    solar: [
      { key: 'solar', label: 'Overview' },
      { key: 'sun', label: 'Sun' },
      { key: 'mercury', label: 'Mercury' },
      { key: 'venus', label: 'Venus' },
      { key: 'earth_solar', label: 'Earth' },
      { key: 'mars', label: 'Mars' },
      { key: 'jupiter', label: 'Jupiter' },
      { key: 'saturn', label: 'Saturn' },
      { key: 'uranus', label: 'Uranus' },
      { key: 'neptune', label: 'Neptune' },
      { key: 'pluto', label: 'Pluto' },
      { key: 'earth', label: 'ESA Europe' },
      { key: 'gaia', label: 'Gaia L2' }
    ]
  };
  let activeFreeDomain = 'cosmic';
  let activeFreeStopKey = 'galaxy';
  const domWrap = document.createElement('div');
  domWrap.className = 'free-domain';
  domWrap.setAttribute('role', 'group');
  domWrap.setAttribute('aria-label', 'Free-flight realm');
  const domBtns = {};
  for (const [dk, dl] of [['cosmic', 'Cosmos'], ['solar', 'Solar System']]) {
    const db = document.createElement('button');
    db.type = 'button';
    db.className = 'free-dom-btn' + (dk === activeFreeDomain ? ' is-active' : '');
    db.dataset.domain = dk;
    db.textContent = dl;
    db.setAttribute('aria-pressed', String(dk === activeFreeDomain));
    db.addEventListener('click', () => {
      callbacks.onUiSfx?.('filter');
      const target = dk === 'solar' ? 'solar' : 'galaxy';
      setFreeDomain(dk);
      setActiveFreeStop(target);
      callbacks.onFreeStop(target);
    });
    domWrap.appendChild(db);
    domBtns[dk] = db;
  }
  const domSep = document.createElement('span');
  domSep.className = 'free-sep';
  domSep.setAttribute('aria-hidden', 'true');
  const stopBtnWrap = document.createElement('div');
  stopBtnWrap.style.display = 'contents';
  el.freeStops.append(domWrap, domSep, stopBtnWrap);

  const renderFreeStopBtns = () => {
    stopBtnWrap.innerHTML = '';
    const list = FREE_DOMAINS[activeFreeDomain] || FREE_DOMAINS.cosmic;
    for (const s of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill-btn' + (s.key === activeFreeStopKey ? ' is-active' : '');
      b.dataset.stop = s.key;
      b.textContent = s.label;
      b.addEventListener('click', () => {
        setActiveFreeStop(s.key);
        callbacks.onUiSfx?.('filter');
        callbacks.onFreeStop(s.key);
      });
      stopBtnWrap.appendChild(b);
    }
  };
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
  let showAllMissions = typeof window !== 'undefined' ? window.innerWidth >= 1024 : false;
  const syncMissionTray = () => {
    if (el.btnFreeMissions) {
      el.btnFreeMissions.hidden = activeFreeDomain !== 'solar';
      el.btnFreeMissions.classList.toggle('is-on', showAllMissions);
      el.btnFreeMissions.setAttribute('aria-pressed', String(showAllMissions));
    }
    if (el.btnFreeAlphaCen) el.btnFreeAlphaCen.hidden = activeFreeDomain !== 'solar';
    if (el.btnFreeMilkyWay) el.btnFreeMilkyWay.hidden = activeFreeDomain !== 'solar';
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
    if (el.btnFreeMilkyWay) el.btnFreeMilkyWay.hidden = next !== 'solar';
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
    for (const [dk, db] of Object.entries(domBtns)) {
      const on = dk === activeFreeDomain;
      db.classList.toggle('is-active', on);
      db.setAttribute('aria-pressed', String(on));
    }
    renderFreeStopBtns();
  };
  const setActiveFreeStop = (key) => {
    activeFreeStopKey = key;
    markMissionVisited(key);
    for (const btn of stopBtnWrap.querySelectorAll('.pill-btn[data-stop]')) {
      btn.classList.toggle('is-active', btn.dataset.stop === key);
    }
    for (const [id, mb] of missionBtns.entries()) {
      mb.classList.toggle('is-active', id === key);
    }
  };
  renderFreeStopBtns();
  syncMissionTray();

  function matchesTheme(c, tf) {
    if (!tf || tf === 'all' || tf === 'showcase') return true;
    if (tf === 'candidates') return c.isShowcase && c.showcase_group === 'mystery';
    if (tf === 'ztf_eb') return c.isShowcase && !!c.ztf_eb_badge;
    if (tf === 'known_ref') return c.isShowcase && c.showcase_group === 'known_ref';
    if (tf === 'artefacts') return c.isShowcase && c.showcase_group === 'artefact_lesson';
    if (tf === 'unconfirmed') return c.isShowcase && c.showcase_group === 'unconfirmed_corner';
    return true;
  }

  // Populate Case List in Star Map dock (supports all 1,915 walkable stars with fast batched DOM)
  const SEARCH_LANDMARKS = [
    { c: ALPHA_CEN_LANDMARK, tag: 'TRIPLE', col: '#ffd980', hay: 'alpha centauri proxima centauri a b c rigil kentaurus toliman triple star nearest exoplanet s1 c1 jwst 4.24 4.37 ly' },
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
      c: { id: `GIANT:${g.id}`, publicId: g.name, shortId: g.short, shortName: g.tagline, headlineMetric: g.diamLabel, distLabel: `1:1 · ${g.tierLabel}` },
      tag: '1:1 GIANT',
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
        if (!matchesTheme(c, activeThemeFilter)) continue;
      } else {
        const hay = `${c.source_id || ''} ${c.publicId || ''} ${c.shortName || ''} ${c.stageType || ''} ${c.showcase_group || ''} ${c.colour_badge || ''} ${c.artefact_mechanism || ''} ${c.simbad_types || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      filtered.push(c);
    }
    visibleList = filtered;
    const totalShown = filtered.length + matchedLandmarks.length;
    const countTxt = totalShown.toLocaleString('en-US');
    if (el.mapListHint) el.mapListHint.textContent = `${countTxt} shown`;
    if (el.dockExpandLabel) el.dockExpandLabel.textContent = `Stars · ${countTxt}`;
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
      const tags = [];
      if (c.isShowcase) tags.push('<span class="top-tag">★</span>');
      if (c.ztf_eb_badge) tags.push('<span class="top-tag">ZTF EB</span>');
      else if (c.hasZtfOverlay) tags.push('<span class="top-tag">ZTF</span>');
      if (c.pixel_verdict === 'CLEAN') tags.push('<span class="top-tag">CLEAN</span>');
      btn.innerHTML = `
        <span class="case-swatch" style="background:${swatchCol}"></span>
        <div class="case-row-main">
          <div class="case-row-top">
            <span class="case-row-title" title="${escHtml(c.shortName)}">${escHtml(c.shortName)}</span>
            <span class="case-row-met">${escHtml(c.headlineMetric)}</span>
          </div>
          <div class="case-row-sub" title="${escHtml(c.publicId || c.id)}">${escHtml(idLbl)}${tags.join('')} · ${escHtml(c.distShort || c.distLabel)}</div>
        </div>
      `;
      btn.addEventListener('click', () => callbacks.onWarpToCase(c.id));
      frag.appendChild(btn);
    }
    if (filtered.length > limit) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'case-load-more';
      more.textContent = `Show all ${countTxt} stars (+${(filtered.length - limit).toLocaleString('en-US')})`;
      more.addEventListener('click', () => {
        listRenderLimit = filtered.length;
        renderCaseList(el.caseSearch.value, true);
      });
      frag.appendChild(more);
    }
    el.caseList.appendChild(frag);
  }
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
      <div class="m-short-kicker">In Short</div>
      <ul>
        <li><b>What this is:</b> A private screening of 46,337 ESA Gaia DR4 light curves (2014 to 2020) yielding 714 Tier A stars (27 unlisted; 500 of 714 enter via Test 4 outside calibrated Bin 3) plus 1,914 AI-screened stars (+ 1 known binary benchmark = 1,915 walkable, all with full light curves), a 575-star exploratory shortlist, 410 default cleaner picks (426 union with the 50 featured stories), and 217 pixel-audited curves.</li>
        <li><b>What it is not:</b> Every candidate stays a candidate, not an established astrophysical object. Default 3D views show only the observed shape (with a translucent "unknown" silhouette sized from depth); two AI readers inspecting the same PNG act as a visual screening filter, not independent measurements. Independent human verification is welcome.</li>
        <li><b>How to inspect &amp; reuse:</b> Public Zenodo package ${escHtml(SITE.version)} (11 public files, 1.04 GiB, incl. frozen calibrated weights and SHA256SUMS; reserved version DOI <a href="${escHtml(SITE.doiUrl)}" target="_blank" rel="noopener"><code>${escHtml(SITE.doi)}</code></a>, concept DOI <a href="${escHtml(SITE.conceptDoiUrl)}" target="_blank" rel="noopener"><code>${escHtml(SITE.conceptDoi)}</code></a>; pipeline repo <a href="${escHtml(SITE.pipelineRepo)}" target="_blank" rel="noopener">gaia-dr4-dip-candidates</a>, Apache-2.0), data/docs/weights CC BY-NC 4.0 (ESA Gaia DR4: CC BY-NC 3.0 IGO, Credit: ESA/Gaia/DPAC). Read 64-bit Gaia DR4 <code>source_id</code> values strictly as text; the separate ESA Context layer (Sgr A*, 26 solid Gaia DR4 black holes BH1 to BH26 from arXiv:2612.04279, 10 nebulae, LMC, SMC, M31, M33) is published reference context, not part of this dataset (on by default in Star Map, toggleable via Landmarks).</li>
      </ul>
    `;
    el.methodsBody.appendChild(shortBox);
    addToc('m-short', 'In short');

    const chartsWrap = document.createElement('section');
    chartsWrap.id = 'm-charts';
    chartsWrap.innerHTML = buildMethodsChartsHtml();
    el.methodsBody.appendChild(chartsWrap);
    addToc('m-charts', 'Charts');

    const shortLabels = ['Scope', 'Tests & Rules', 'Follow-up', '575 Shortlist', 'Sweep & ZTF', 'Personal Note', 'Context & Licence'];
    (methods.sections || []).forEach((sec, idx) => {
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
          <span class="proj-name">Salt Engine <small>(saltkit-webgl v2.0.1)</small></span>
          <span class="proj-tag is-gold">Powers this 3D demo</span>
        </div>
        <p class="proj-desc">Because everything tastes a little better with a pinch of salt - and when collaborating with AI agents, Salt simply brings out more. A custom, super-small WebGL2 engine (62.8 KB gzipped core, built on Three.js r187) engineered to squeeze the best visuals out of everyday integrated laptop GPUs. Ships with Code Mode (2 default MCP tools, 50 <code>salt.*</code> methods in one call) and headless browser checks so agents can build, render, and verify 3D scenes without guessing.</p>
        <p class="proj-why"><b>Great for you if:</b> you want smooth, browser-based 3D apps or visualisations that run on normal laptops without Unity, Godot, or a gaming GPU.</p>
        <div class="proj-meta">JavaScript · Apache-2.0 · 448 subpath exports · github.com/fabian-juenemann/salt-engine &#8599;</div>
      </a>
      <div class="proj-grid">
        <a class="proj-card" href="https://github.com/fabian-juenemann/gaia-dr4-dip-candidates" target="_blank" rel="noopener">
          <div class="proj-top">
            <span class="proj-name">gaia-dr4-dip-candidates</span>
            <span class="proj-tag">Pipeline &amp; verifier</span>
          </div>
          <p class="proj-desc">Reproducible analysis pipeline behind this catalogue: Detector v2.1 inference, all six artefact tests, and a one-command verifier (<code>verify_release.py</code>) for the Zenodo v1.0.0 package.</p>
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
      <p class="proj-foot">All repositories &amp; profile: <a href="https://github.com/fabian-juenemann" target="_blank" rel="noopener">github.com/fabian-juenemann &#8599;</a> · Zenodo v1.0.0 dataset: <a href="${escHtml(SITE.doiUrl)}" target="_blank" rel="noopener">${escHtml(SITE.doi)} &#8599;</a></p>
    `;
    el.methodsBody.appendChild(projSec);
    addToc('m-projects', 'Projects');

    if (methods.credits?.length) {
      const ul = document.createElement('ul');
      ul.id = 'm-credits';
      ul.className = 'm-credits';
      for (const cr of methods.credits) {
        const li = document.createElement('li');
        li.textContent = cr;
        ul.appendChild(li);
      }
      el.methodsBody.appendChild(ul);
      addToc('m-credits', 'Credits');
    }

    const scrollMethodsTo = (id, smooth = true) => {
      const body = el.methodsBody;
      const target = body?.querySelector(`#${id}`);
      if (!body || !target) return;
      const top = Math.max(0, body.scrollTop + target.getBoundingClientRect().top - body.getBoundingClientRect().top - 14);
      body.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
    };

    if (el.methodsToc) {
      el.methodsToc.innerHTML = '';
      for (const item of tocItems) {
        const b = document.createElement('button');
        b.className = 'toc-pill';
        b.textContent = item.label;
        b.addEventListener('click', () => scrollMethodsTo(item.id, true));
        el.methodsToc.appendChild(b);
      }
    }

    el.methodsAuthor.textContent = `${SITE.author} · ${SITE.authorYear}`;
    el.methodsDoi.textContent = `${SITE.licence} · ${SITE.doiPlaceholder}`;
  }
  buildMethodsDialog();

  // Light-curve Retina Canvas renderer (supports both schematic verified-metric preview & real epoch arrays)
  const lcCtx = el.lcCanvas.getContext('2d');
  let lcScrubbing = false;

  // Resolve real lightcurve (full normalized Gaia DR4 curve for all 1,915 walkable stars)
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

  function getLcWindow(caseObj, real) {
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

  function drawLightCurve(caseObj, phase, getFluxAt) {
    if (!caseObj || !lcCtx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = el.lcCanvas.getBoundingClientRect();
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
      scanColor(real.flux_bp); scanColor(real.flux_rp);
      const padY = Math.max(0.025, (hi - lo) * 0.14);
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
      if (!real.markedOnly) {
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
      plotDots(real.flux_rp, 'rgba(217,123,115,0.80)', 1.9, 'diamond');
      plotDots(real.flux_bp, 'rgba(142,200,246,0.84)', 1.9);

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

      // Detector-marked halo rings (coral-amber)
      if (real.marked) {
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
      const cx = xOf((tCur - t0) / span);
      lcCtx.strokeStyle = 'rgba(232,196,122,0.72)';
      lcCtx.lineWidth = 1.05;
      lcCtx.beginPath(); lcCtx.moveTo(cx, padT); lcCtx.lineTo(cx, H - padB); lcCtx.stroke();

      let bestI = -1, bestD = Infinity;
      for (let i = 0; i < real.t_day.length; i++) {
        const t = real.t_day[i];
        if (t < t0 || t > t1 || !Number.isFinite(real.flux_g?.[i])) continue;
        const d = Math.abs(t - tCur);
        if (d < bestD) { bestD = d; bestI = i; }
      }
      if (bestI >= 0) {
        const bt = real.t_day[bestI];
        const bg = real.flux_g[bestI];
        const bbp = real.flux_bp?.[bestI];
        const brp = real.flux_rp?.[bestI];
        lcCtx.fillStyle = '#e8c47a';
        lcCtx.beginPath(); lcCtx.arc(xOf((bt - t0) / span), yOf(bg), 4.0, 0, Math.PI * 2); lcCtx.fill();
        const deltaPct = (bg - 1.0) * 100;
        const dStr = Math.abs(deltaPct) < 0.4 ? 'normal' : `${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(0)}%`;
        const parts = [formatGaiaDate(bt), dStr];
        if (Number.isFinite(bbp)) parts.push(`Blue ${bbp.toFixed(2)}`);
        if (Number.isFinite(brp)) parts.push(`Red ${brp.toFixed(2)}`);
        el.lcFluxReadout.textContent = parts.join(' · ');
      } else {
        el.lcFluxReadout.textContent = `d${Math.round(tCur)}`;
      }

      // Calendar / day axis
      lcCtx.fillStyle = 'rgba(242,240,234,0.44)';
      lcCtx.textAlign = 'left';
      lcCtx.fillText(lcZoomed ? `d${Math.round(t0)}` : formatGaiaDate(t0), padL, H - 6);
      lcCtx.textAlign = 'center';
      lcCtx.fillText(formatGaiaDate((t0 + t1) * 0.5), padL + pw * 0.5, H - 6);
      lcCtx.textAlign = 'right';
      lcCtx.fillText(lcZoomed ? `d${Math.round(t1)}` : formatGaiaDate(t1), W - padR, H - 6);
      lastLcPlotGeom = { padL, padR, padT, padB, pw, ph, t0, t1, tGaia0, tGaia1, yMin, yMax, real };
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
    const mx = ev.clientX - rect.left;
    if (mx < g.padL || mx > rect.width - g.padR) { el.lcHoverTip.hidden = true; return; }
    const tHover = g.t0 + ((mx - g.padL) / Math.max(1, g.pw)) * (g.t1 - g.t0);
    let bestI = -1, bestD = Infinity;
    const arr = g.real.t_day;
    for (let i = 0; i < arr.length; i++) {
      const t = arr[i];
      if (t < g.t0 || t > g.t1 || !Number.isFinite(g.real.flux_g?.[i])) continue;
      const d = Math.abs(t - tHover);
      if (d < bestD) { bestD = d; bestI = i; }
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
  el.phaseSlider.addEventListener('pointerdown', () => callbacks.onScrubState?.(true));
  el.phaseSlider.addEventListener('pointerup', () => callbacks.onScrubState?.(false));
  el.phaseSlider.addEventListener('pointercancel', () => callbacks.onScrubState?.(false));
  el.phaseSlider.addEventListener('input', () => callbacks.onScrubPhase(parseFloat(el.phaseSlider.value)));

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
    const skip = fromFilm || !caseObj || caseObj.isContext || caseObj.kind === 'black-hole'
      || caseObj.stageType === 'solar-home' || caseObj.stageType === 'black-hole'
      || caseObj.stageType === 'artefact-epsl' || caseObj.stageType === 'instrument-artefact'
      || caseObj.stageType === 'microlensing';
    if (skip || !Number.isFinite(caseObj?.bp_rp)) {
      badge.hidden = true;
      return;
    }
    const phys = estimateStarPhysics(caseObj);
    const tint = phys.swatchHex;
    const teffStr = phys.teff.toLocaleString('en-US');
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
          <text x="28" y="10" text-anchor="middle" fill="${tint}" font-family="monospace" font-size="7.6">${phys.spectral}</text>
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
        <b>${escHtml(phys.fullCategory)}</b>
        <em>${escHtml(line2)}</em>
        <span>${escHtml(phys.sizeNote)}</span>
      </div>
    `;
    badge.hidden = false;
  }

  let userTriedMorph = false;
  function updateOcculterOverlay(caseObj, fromFilm = false) {
    if (!el.occulterBadge || !el.hypOverrideBanner) return;
    if (!caseObj || caseObj.isContext) {
      el.occulterBadge.hidden = true;
      el.hypOverrideBanner.hidden = true;
      return;
    }
    if (fromFilm) {
      el.occulterBadge.hidden = true;
      if (activeModelOverride) {
        el.hypOverrideBanner.classList.remove('is-observed');
        el.hypOverrideBanner.textContent = `STEP 2 · ONE POSSIBLE EXPLANATION: ${(MODEL_LABELS[activeModelOverride] || activeModelOverride).toUpperCase()} · NOT PROVEN`;
        el.hypOverrideBanner.hidden = false;
      } else if (OBSERVATIONAL_DIP_STAGES.has(caseObj.stageType) && !caseObj.is_artefact) {
        el.hypOverrideBanner.classList.add('is-observed');
        el.hypOverrideBanner.textContent = 'STEP 1 · WHAT GAIA SAW · OBSERVED ONLY (NOT A GUESS)';
        el.hypOverrideBanner.hidden = false;
      } else {
        el.hypOverrideBanner.hidden = true;
      }
      return;
    }
    if (activeModelOverride) {
      el.occulterBadge.hidden = true;
      el.hypOverrideBanner.classList.remove('is-observed');
      el.hypOverrideBanner.textContent = `ILLUSTRATIVE HYPOTHESIS · ${(MODEL_LABELS[activeModelOverride] || activeModelOverride).toUpperCase()} · NOT ESTABLISHED`;
      el.hypOverrideBanner.hidden = false;
      return;
    }
    el.hypOverrideBanner.hidden = true;
    const isObsDip = OBSERVATIONAL_DIP_STAGES.has(caseObj.stageType) && !caseObj.is_artefact;
    const depth = Number.isFinite(caseObj.markedDepth) ? caseObj.markedDepth : (caseObj.g_depth || 0);
    if (isObsDip && depth > 0.0005) {
      const wPct = Math.round(Math.sqrt(Math.max(0, Math.min(1, depth))) * 100);
      const hasModels = !!(caseObj.isShowcase && !String(caseObj.stageType || '').startsWith('known-') && caseObj.competing_models?.length);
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

  // Nebula Original-Image Postcard Card
  function lookbackText(distLy) {
    if (distLy >= 7500) return 'This light began its journey when early farmers first settled Mesopotamia and Anatolia.';
    if (distLy >= 6000) return 'This light left roughly two thousand years before Egypt built the Great Pyramid.';
    if (distLy >= 5000) return 'This light set out around the time the first Sumerian writing and Stonehenge appeared.';
    if (distLy >= 3000) return 'This light departed around the late Bronze Age, over three millennia ago.';
    if (distLy >= 2000) return 'This light left Earth\'s cosmic neighbourhood around the era of ancient Greece and Rome.';
    if (distLy >= 1000) return 'This light left during the early Middle Ages, long before telescopes existed.';
    return 'This light departed around the fourteenth century, during the late Middle Ages.';
  }

  function showNebulaCard(neb) {
    if (!el.nebulaCard || !neb) return;
    activeNebula = neb;
    const src = `${SITE.assetRoot}nebulae/${neb.file}`;
    if (el.nebImg) { el.nebImg.src = src; el.nebImg.alt = `${neb.publicId} (${neb.telescope})`; }
    if (el.nebTitle) el.nebTitle.textContent = neb.publicId;
    if (el.nebMeta) {
      const parts = [neb.telescope, neb.wavelength, neb.distLabel, neb.realSizeLy, `l ${neb.gal_l.toFixed(1)}°, b ${neb.gal_b >= 0 ? '+' : ''}${neb.gal_b.toFixed(1)}°`].filter(Boolean);
      el.nebMeta.textContent = parts.join(' · ');
    }
    if (el.nebLookback) el.nebLookback.textContent = lookbackText(neb.distLy || 1000);
    if (el.nebDesc) el.nebDesc.textContent = neb.summary || neb.shortName || '';
    if (el.nebCredit) el.nebCredit.textContent = neb.credit || neb.telescope || '';
    el.nebulaCard.hidden = false;
    if (el.mapGuideToast) el.mapGuideToast.hidden = true;
  }
  function hideNebulaCard() {
    activeNebula = null;
    if (el.nebulaCard) el.nebulaCard.hidden = true;
  }
  el.btnNebClose?.addEventListener('click', hideNebulaCard);
  el.btnNebZoomImg?.addEventListener('click', () => {
    if (!activeNebula || !el.pngDialog) return;
    el.pngImg.src = `${SITE.assetRoot}nebulae/${activeNebula.file}`;
    el.pngNote.textContent = `${activeNebula.publicId} · ${activeNebula.credit} · ${activeNebula.distLabel} (Context image, not part of Gaia DR4 dip dataset)`;
    el.pngDialog.showModal();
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
  let activeSolarKey = null;
  function setSolarOrbitPaused(paused) {
    if (!el.btnSolOrbit) return;
    const p = !!paused;
    el.btnSolOrbit.textContent = p ? 'Orbits: Hold' : 'Orbits: Live';
    el.btnSolOrbit.classList.toggle('is-paused', p);
    el.btnSolOrbit.setAttribute('aria-pressed', String(p));
  }
  function hideSolarCard() {
    activeSolarKey = null;
    if (el.solarCard) el.solarCard.hidden = true;
    if (el.solStarFilter) el.solStarFilter.hidden = true;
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
        badge: `TOP 20 GIANT #${g.rank} · ${g.status}`,
        tagline: `${g.locLabel} · ${g.distLabel}`,
        stats: g.stats,
        summary: g.note,
        highlight: g.highlight,
        giantId: g.id,
        children: []
      };
    }
    return null;
  }
  function showSolarCard(key, { orbitsPaused, isOrbit = true } = {}) {
    if (!el.solarCard) return;
    const info = resolveSolarInfo(key);
    if (!info) { hideSolarCard(); return; }
    activeSolarKey = key;
    hideFreeTutorial(false);
    hideNebulaCard();
    const isGiantPos = typeof key === 'string' && key.startsWith('GIANT_POS_');
    const isCos = COSMIC_CARD_SET.has(key) || isGiantPos;
    const chLbl = el.solChildrenWrap?.querySelector('.sol-children-lbl');
    if (chLbl) chLbl.textContent = isGiantPos ? '1:1 SCALE STUDIO' : isCos ? 'NEARBY IN SPACE' : 'IN THIS SYSTEM';
    document.body.classList.toggle('has-solar-focus', !!isOrbit);
    markMissionVisited(key);
    if (el.solBadge) el.solBadge.textContent = info.badge || 'SOLAR SYSTEM';
    if (el.btnSolParent) {
      if (info.giantId) {
        el.btnSolParent.textContent = '★ Compare 1:1 ↗';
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
    if (el.solStats) {
      el.solStats.innerHTML = (info.stats || []).slice(0, 3)
        .map(s => `<div class="sol-stat"><small>${escHtml(s.k)}</small><b>${escHtml(s.v)}</b></div>`).join('');
    }
    if (el.solSummary) el.solSummary.textContent = info.summary || '';
    if (el.solHighlight) {
      if (info.highlight) { el.solHighlight.textContent = info.highlight; el.solHighlight.hidden = false; }
      else { el.solHighlight.textContent = ''; el.solHighlight.hidden = true; }
    }
    if (el.solStarFilter) el.solStarFilter.hidden = key !== 'sun';
    syncStarFilterUi();
    if (el.solChildrenWrap && el.solChildren) {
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
  el.btnFreeMilkyWay?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); callbacks.onReturnMilkyWay?.(); });
  el.btnVisitAlphaCen?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); callbacks.onVisitAlphaCen?.(); });
  const AC_TOUR_ORDER = ['full', 'a', 's1', 'b', 'proxima', 'pd', 'pb', 'pc'];
  let activeAcMode = 'full';
  let activeAcPaused = false;
  function renderAlphaCenCard(mode) {
    if (!el.acWorlds) return;
    const isAc = !!currentCase?.isAlphaCen;
    const sumBlk = $('caseSummaryBlock');
    const hypBlk = $('caseHypBlock');
    if (!isAc) {
      el.acWorlds.innerHTML = '';
      el.acWorlds.hidden = true;
      if (!currentCase?.isScaleGiants) {
        el.caseDrawer?.classList.remove('is-ac-single');
        if (sumBlk) sumBlk.hidden = false;
        if (hypBlk) hypBlk.hidden = false;
      }
      return;
    }
    const worlds = Array.isArray(currentCase.worlds) ? currentCase.worlds : [];
    const w = worlds.find(item => item.id === mode || item.focus === mode);
    el.caseDrawer?.classList.toggle('is-ac-single', !!w);
    if (!w) {
      // Overview ('full' or 'ab'): show the concise triple-system summary instead of a giant 7-card stack
      el.acWorlds.innerHTML = `
        <div class="ac-card-foot" style="margin-top:0;padding-top:0;border-top:none;">
          <button type="button" class="mini-btn" data-ac-step="-1">← Prev body</button>
          <button type="button" class="mini-btn" id="btnAcOrbit" aria-pressed="${activeAcPaused}">${activeAcPaused ? 'Orbits: Hold' : 'Orbits: Live'}</button>
          <button type="button" class="mini-btn" data-ac-step="1">Start tour →</button>
        </div>`;
      el.acWorlds.hidden = false;
      if (sumBlk) sumBlk.hidden = false;
      if (hypBlk) hypBlk.hidden = false;
      return;
    }
    // Single star or planet focused: show ONLY this body's sleek planet-style info card!
    const statsHtml = (w.stats || []).slice(0, 3)
      .map(s => `<div class="sol-stat"><small>${escHtml(s.k)}</small><b>${escHtml(s.v)}</b></div>`).join('');
    el.acWorlds.innerHTML = `
      <div class="ac-card">
        <div class="ac-w-top" style="margin-bottom:4px;">
          <span class="ac-w-tag is-${escHtml(w.tone || 'gold')}">${escHtml(w.status)}</span>
          <button type="button" class="sol-parent-btn" data-ac="full">↑ Full Triple</button>
        </div>
        <h3 style="margin:0 0 2px;font-size:17px;font-weight:400;color:var(--ivory);">${escHtml(w.name)}${w.aka ? `<span class="ac-w-aka">${escHtml(w.aka)}</span>` : ''}</h3>
        ${w.tagline ? `<div class="sol-tagline">${escHtml(w.tagline)}</div>` : ''}
        ${statsHtml ? `<div class="sol-stats">${statsHtml}</div>` : ''}
        <p class="sol-summary">${escHtml(w.note)}</p>
        ${w.highlight ? `<p class="sol-highlight">${escHtml(w.highlight)}</p>` : ''}
        <div class="ac-card-foot">
          <button type="button" class="mini-btn" data-ac-step="-1">← Prev</button>
          <button type="button" class="mini-btn" id="btnAcOrbit" aria-pressed="${activeAcPaused}">${activeAcPaused ? 'Orbits: Hold' : 'Orbits: Live'}</button>
          <button type="button" class="mini-btn" data-ac-step="1">Next →</button>
        </div>
      </div>`;
    el.acWorlds.hidden = false;
    if (sumBlk) sumBlk.hidden = true;
    if (hypBlk) hypBlk.hidden = true;
  }
  function setAlphaCenFocus(mode) {
    activeAcMode = mode || 'full';
    if (el.acFocusRow) {
      for (const b of el.acFocusRow.querySelectorAll('.ac-fbtn')) {
        b.classList.toggle('is-active', b.dataset.ac === activeAcMode);
      }
    }
    renderAlphaCenCard(activeAcMode);
    if (el.starFilterBar && currentCase?.isAlphaCen) {
      const isPlanet = activeAcMode === 's1' || activeAcMode === 'pd' || activeAcMode === 'pb' || activeAcMode === 'pc';
      el.starFilterBar.hidden = isPlanet || document.body.classList.contains('from-film');
    }
  }
  el.acFocusRow?.addEventListener('click', ev => {
    const b = ev.target.closest?.('.ac-fbtn[data-ac]');
    if (!b) return;
    callbacks.onUiSfx?.('filter');
    setAlphaCenFocus(b.dataset.ac);
    callbacks.onSetAlphaCenFocus?.(b.dataset.ac);
  });

  // Top 20 Cosmic Giants 1:1 Scale Studio UI (clean rail + dropdown + visual ratio bar + live ruler)
  let activeGiantId = 'stephenson2_18';
  let activeGiantTier = 'all';
  let lastRulerSig = '';
  let rulerBarEl = null;
  function giantMatchesTier(g, tier) {
    if (tier === 'all') return true;
    if (tier === 'star') return g.tier === 'star' || g.tier === 'planet';
    if (tier === 'bh') return g.tier === 'bh';
    return g.tier === 'nebula' || g.tier === 'galaxy' || g.tier === 'jet' || g.tier === 'web';
  }
  function renderGiantsNav() {
    if (el.giantsRail) {
      el.giantsRail.innerHTML = SCALE_GIANTS_LIST.map(g => {
        const cls = g.tier === 'bh' ? 'is-bh' : (g.tier === 'web' || g.tier === 'jet' || g.tier === 'galaxy' || g.tier === 'nebula') ? 'is-deep' : 'is-star';
        const act = g.id === activeGiantId ? ' is-active' : '';
        const dim = giantMatchesTier(g, activeGiantTier) ? '' : ' is-dim';
        return `<button type="button" class="g-dot ${cls}${act}${dim}" data-giant="${escHtml(g.id)}" title="#${g.rank} ${escHtml(g.name)} (${escHtml(g.diamLabel)})"></button>`;
      }).join('');
    }
    if (el.giantsSelect) {
      const items = SCALE_GIANTS_LIST.filter(g => giantMatchesTier(g, activeGiantTier));
      el.giantsSelect.innerHTML = items.map(g =>
        `<option value="${escHtml(g.id)}"${g.id === activeGiantId ? ' selected' : ''}>#${g.rank} · ${escHtml(g.name)} (${escHtml(g.diamLabel.replace(/\s*\(.*/, ''))})</option>`
      ).join('');
    }
  }
  function renderGiantsCard(id) {
    if (!el.giantsCard) return;
    const isG = !!currentCase?.isScaleGiants;
    const sumBlk = $('caseSummaryBlock');
    const hypBlk = $('caseHypBlock');
    if (!isG) {
      el.giantsCard.innerHTML = '';
      el.giantsCard.hidden = true;
      updateGiantsRuler(null);
      return;
    }
    const idx = Math.max(0, SCALE_GIANTS_LIST.findIndex(g => g.id === id));
    const g = SCALE_GIANTS_LIST[idx];
    activeGiantId = g.id;
    if (el.starFilterBar) el.starFilterBar.hidden = g.tier !== 'star';
    syncStarFilterUi();
    el.caseDrawer?.classList.add('is-ac-single');
    if (el.giantsCounter) el.giantsCounter.textContent = `${g.rank} / ${SCALE_GIANTS_LIST.length}`;
    const statsHtml = (g.stats || []).slice(0, 3)
      .map(s => `<div class="sol-stat"><small>${escHtml(s.k)}</small><b>${escHtml(s.v)}</b></div>`).join('');
    const rb = g.ratio;
    let ratioHtml = '';
    if (rb) {
      const heroW = rb.invert ? Math.max(3, rb.refPct) : 100;
      const refW = rb.invert ? 100 : Math.max(rb.magnified ? 1.8 : 2.5, rb.refPct);
      const refNote = rb.magnified ? ' (bar magnified)' : '';
      ratioHtml = `
        <div class="g-ratio">
          <div class="g-ratio-head"><span>1:1 DIAMETER RATIO</span><b>${escHtml(rb.ratioText)}</b></div>
          <div class="g-ratio-row"><span>${escHtml(g.short)}</span><div class="g-bar"><i style="width:${heroW}%;background:#f0cf88;"></i></div></div>
          <div class="g-ratio-row"><span>${escHtml(rb.ref)}${refNote}</span><div class="g-bar"><i style="width:${refW}%;background:${escHtml(rb.color || '#7ec8ff')};"></i></div></div>
        </div>`;
    }
    const flyBtn = g.flyKey
      ? `<button type="button" class="g-fly-btn" data-giant-fly="${escHtml(g.flyKey)}">Visit real spot in 3D space ↗</button>`
      : '';
    el.giantsCard.innerHTML = `
      <div class="ac-card g-card">
        <div class="g-meta-row">
          <span class="ac-w-tag is-${escHtml(g.tone || 'gold')}">${escHtml(g.status)} · ${escHtml(g.tierLabel)}</span>
          <span class="g-loc">${escHtml(g.distLabel)}</span>
        </div>
        <h3 class="g-title">${escHtml(g.name)}</h3>
        <div class="g-where">${escHtml(g.locLabel || '')}</div>
        <div class="sol-tagline">${escHtml(g.tagline)}</div>
        <div class="sol-stats">${statsHtml}</div>
        ${ratioHtml}
        <p class="sol-summary">${escHtml(g.note)}</p>
        <p class="sol-highlight">${escHtml(g.highlight)}</p>
        ${flyBtn}
      </div>`;
    el.giantsCard.hidden = false;
    if (sumBlk) sumBlk.hidden = true;
    if (hypBlk) hypBlk.hidden = true;
    renderGiantsNav();
  }
  function updateGiantsRuler(state) {
    if (!el.giantsRuler) return;
    if (!state) {
      if (!el.giantsRuler.hidden) { el.giantsRuler.hidden = true; lastRulerSig = ''; }
      return;
    }
    const sig = `${state.span}|${state.mid}|${state.note}|${state.credit}|${(state.items || []).map(x => x.label + x.sub + x.dashed).join(',')}`;
    if (sig !== lastRulerSig) {
      lastRulerSig = sig;
      const chips = (state.items || []).map(it =>
        `<span class="gr-chip${it.isHero ? ' is-hero' : ''}"><i style="${it.dashed ? `border-top:2px dashed ${it.color};background:none;height:0;border-radius:0;` : `background:${it.color};`}"></i><b>${escHtml(it.label)}</b> <em>${escHtml(it.sub || '')}</em></span>`
      ).join('');
      el.giantsRuler.innerHTML = `
        <div class="gr-legend">${chips}</div>
        <div class="gr-bar-wrap">
          <div class="gr-caliper" style="width:${Math.round(state.pxW)}px;">
            <span class="gr-t gr-t0">0</span>
            <span class="gr-t gr-tm">${escHtml(state.mid)}</span>
            <span class="gr-t gr-t1">${escHtml(state.span)}</span>
          </div>
          <span class="gr-note">${escHtml(state.note)}</span>
        </div>
        ${state.credit ? `<div class="gr-credit">${escHtml(state.credit)}</div>` : ''}`;
      rulerBarEl = el.giantsRuler.querySelector('.gr-caliper');
    } else if (rulerBarEl) {
      rulerBarEl.style.width = `${Math.round(state.pxW)}px`;
    }
    el.giantsRuler.hidden = false;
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
    callbacks.onSetAlphaCenFocus?.(activeGiantId);
  }
  el.btnGiantPrev?.addEventListener('click', () => stepGiant(-1));
  el.btnGiantNext?.addEventListener('click', () => stepGiant(1));
  function updateCaseStarFilterVisibility(isFilm = document.body.classList.contains('from-film')) {
    if (!el.starFilterBar || !currentCase) return;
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
    const nonStar = !!(currentCase.isBlackHole || currentCase.isNebula || /black-hole|\bbh\b|nebula|artefact|microlensing/i.test(stageStr));
    el.starFilterBar.hidden = nonStar;
  }
  function syncStarFilterUi() {
    const mode = getGlobalStarFilter();
    const isHa = mode === 'halpha';
    const isCor = mode === 'coronagraph';
    const tagTxt = isHa ? '656.3 nm · narrowband chromosphere' : isCor ? 'Occulted disc · K-corona / dust · dashed = 1 R*' : '';
    for (const bar of [el.starFilterBar, el.solStarFilter]) {
      if (!bar) continue;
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
    for (const x of el.giantsTierRow.querySelectorAll('[data-gtier]')) x.classList.toggle('is-active', x === b);
    const items = SCALE_GIANTS_LIST.filter(g => giantMatchesTier(g, activeGiantTier));
    if (items.length && !items.some(g => g.id === activeGiantId)) setGiantFocus(items[0].id);
    else renderGiantsNav();
  });
  el.giantsCard?.addEventListener('click', ev => {
    const fl = ev.target.closest?.('[data-giant-fly]');
    if (fl) {
      callbacks.onUiSfx?.('filter');
      const key = fl.dataset.giantFly;
      if (key === 'SGR_A' || key === 'M31' || key === 'LMC') callbacks.onWarpToCase?.(key);
      else callbacks.onFreeStop?.(key);
    }
  });

  // Guided 10-Stop Highlights Tour
  function updateTourBar() {
    if (!el.tourBar) return;
    if (activeTourIdx < 0 || activeTourIdx >= GUIDED_TOUR_10.length) {
      el.tourBar.hidden = true;
      return;
    }
    const stop = GUIDED_TOUR_10[activeTourIdx];
    if (el.tourBarStep) el.tourBarStep.textContent = `GUIDED TOUR · ${activeTourIdx + 1} / ${GUIDED_TOUR_10.length} · ${stop.tag.replace(/^Stop \d+ · /, '').toUpperCase()}`;
    if (el.tourBarHint) el.tourBarHint.textContent = stop.hint;
    if (el.btnTourNext) el.btnTourNext.textContent = activeTourIdx === GUIDED_TOUR_10.length - 1 ? 'Finish tour' : 'Next stop →';
    el.tourBar.hidden = false;
  }
  function startGuidedTour(idx = 0) {
    activeTourIdx = Math.max(0, Math.min(GUIDED_TOUR_10.length - 1, idx));
    mapToastDismissed = true;
    if (el.mapGuideToast) el.mapGuideToast.hidden = true;
    hideNebulaCard();
    updateTourBar();
    callbacks.onWarpToCase(GUIDED_TOUR_10[activeTourIdx].sid);
  }
  function exitGuidedTour() {
    activeTourIdx = -1;
    updateTourBar();
  }
  el.btnStartTour?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); startGuidedTour(0); });
  el.btnToastTour?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); startGuidedTour(0); });
  $('btnToastFeatured')?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    mapToastDismissed = true;
    if (el.mapGuideToast) el.mapGuideToast.hidden = true;
    if (dockCollapsed) setDockCollapsed(false);
    document.querySelector('#filterPills [data-filter="showcase50"]')?.click();
  });
  $('btnToastSolar')?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    mapToastDismissed = true;
    if (el.mapGuideToast) el.mapGuideToast.hidden = true;
    callbacks.onFreeStop?.('solar');
  });
  $('btnToastAlphaCen')?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    mapToastDismissed = true;
    if (el.mapGuideToast) el.mapGuideToast.hidden = true;
    callbacks.onWarpToCase?.('ALPHA_CEN');
  });
  $('btnToastUniverse')?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    mapToastDismissed = true;
    if (el.mapGuideToast) el.mapGuideToast.hidden = true;
    callbacks.onFreeStop?.('observable');
  });
  $('btnToastDeep')?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    mapToastDismissed = true;
    if (el.mapGuideToast) el.mapGuideToast.hidden = true;
    callbacks.onPlayDeepDive?.();
  });
  el.btnToastClose?.addEventListener('click', () => { mapToastDismissed = true; if (el.mapGuideToast) el.mapGuideToast.hidden = true; });
  el.btnTourNext?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    if (activeTourIdx >= GUIDED_TOUR_10.length - 1) {
      exitGuidedTour();
      callbacks.onCloseCase();
    } else {
      startGuidedTour(activeTourIdx + 1);
    }
  });
  el.btnTourExit?.addEventListener('click', exitGuidedTour);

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

  function buildExtLinksHtml(caseObj, isCtx) {
    const links = [];
    const hasEq = Number.isFinite(caseObj.ra_deg) && Number.isFinite(caseObj.dec_deg);
    const raS = hasEq ? caseObj.ra_deg.toFixed(6) : '';
    const decS = hasEq ? caseObj.dec_deg.toFixed(6) : '';
    if (hasEq) {
      links.push(['ESASky', `https://sky.esa.int/esasky/?target=${raS}%20${decS}&hips=DSS2+color&fov=0.05&cooframe=J2000`]);
      links.push(['Aladin', `https://aladin.cds.unistra.fr/AladinLite/?target=${encodeURIComponent(raS + ' ' + decS)}&fov=0.05&survey=P%2FDSS2%2Fcolor`]);
      links.push(['SIMBAD', `https://simbad.cds.unistra.fr/simbad/sim-coo?Coord=${encodeURIComponent(raS + ' ' + decS)}&Radius=5&Radius.unit=arcsec`]);
    } else if (caseObj.simbadIdent || caseObj.source_id) {
      const q = caseObj.simbadIdent || `Gaia DR3 ${caseObj.source_id}`;
      links.push(['SIMBAD', `https://simbad.cds.unistra.fr/simbad/sim-basic?Ident=${encodeURIComponent(q)}`]);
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
    if (caseObj.isContext) { el.caseBadges.innerHTML = ''; return; }
    const chips = [];
    const seen = new Set();
    const add = (txt, tone = '', tip = '') => {
      const key = String(txt || '').trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      chips.push(`<span class="c-badge${tone ? ' is-' + tone : ''}" title="${escHtml(tip || txt)}">${escHtml(txt)}</span>`);
    };
    const cb = COLOUR_BADGE_META[caseObj.colour_badge];
    if (cb) add(cb.label, cb.tone, cb.tip);
    const pv = (caseObj.pixel_verdict || '').toUpperCase();
    const topBadge = (caseObj.statusBadge || '').toUpperCase();
    if (pv === 'CLEAN' && topBadge !== 'PIXEL CLEAN') add('Pixel: CLEAN', 'green', 'Direct pixel-level inspection of the 3-panel light curve found no disqualifying artefact.');
    else if (pv === 'CAVEAT' && topBadge !== 'PIXEL CAVEAT') add('Pixel: CAVEAT', 'amber', 'Direct pixel-level inspection passed with caveat; inspect notes in Data view.');
    else if (pv === 'ARTEFACT' && topBadge !== 'ARTEFACT') add('Pixel: ARTEFACT', 'warn', 'Direct pixel-level inspection flagged this event as an instrumental artefact.');
    else if (!pv) add('Not pixel-audited', '', 'Not part of the 217-star direct pixel-audit sample.');
    if (caseObj.ztf_eb_badge) add('Period matched in ZTF (spectroscopy pending)', 'ztf', 'Periodic eclipses matched in ZTF DR24 (66-tile pilot); spectroscopy pending.');
    if (caseObj.artefact_mechanism) add(ARTEFACT_MECH_LABELS[caseObj.artefact_mechanism] || caseObj.artefact_mechanism, 'warn');
    if (caseObj.is_benchmark_only) add('Benchmark only (not in 1,914)', 'blue');
    if (caseObj.lmc_smc_region) add(`${caseObj.lmc_smc_region} footprint`, 'blue', 'Extragalactic footprint from sky position and negative parallax.');
    el.caseBadges.innerHTML = chips.join('');
  }

  function renderEvidenceStrip(caseObj) {
    if (!el.caseEvidenceStrip) return;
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

  function renderWhatCouldThisBe(caseObj, fromFilm = false) {
    if (!el.caseHypAcc || !el.caseHypBtns || !el.caseHypCard) return;
    const models = Array.isArray(caseObj.competing_models) ? caseObj.competing_models : [];
    const hide = !caseObj.isShowcase || String(caseObj.stageType || '').startsWith('known-') || caseObj.isContext || !models.length;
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
      if (headS) headS.textContent = 'Illustrative schematic · not a real dimming';
      el.caseHypBtns.innerHTML = '';
      el.caseHypBtns.hidden = true;
      hideMorphDock();
      el.caseHypCard.innerHTML = `
        <p class="hc-pro"><b>MECHANISM ·</b> ${escHtml(m.pro_en || 'Matches an instrumental or crowding signature rather than an astrophysical dimming.')}</p>
        ${m.contra_en ? `<p class="hc-con"><b>NOTE ·</b> ${escHtml(m.contra_en)}</p>` : ''}
      `;
      el.caseHypCard.hidden = false;
      return;
    }
    if (headB) headB.textContent = '✦ What could this be?';
    if (headS) headS.textContent = 'Tap a theory to transform 3D view';
    el.caseHypBtns.hidden = false;
    const allBtns = [{ id: '', label: 'Observed', pro_en: '', contra_en: '' }, ...models.map(m => ({ ...m, label: MODEL_LABELS[m.id] || m.id }))];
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

    const selectBtn = (m) => {
      if (m.id) userTriedMorph = true;
      activeModelOverride = m.id || null;
      syncButtons(activeModelOverride);
      if (m.id) {
        setDrawerTab('story');
        let sizeCaveat = '';
        if (m.id === 'exoplanet-transit' || m.id === 'known-planet-candidate') {
          const hp = estimateStarPhysics(caseObj);
          const dep = Math.abs(caseObj.markedDepth ?? caseObj.g_depth ?? 0);
          if (hp.sizeKnown && dep > 0) {
            const rpEst = Math.sqrt(dep / 1.2) * hp.rSun;
            if (rpEst > 0.2) {
              sizeCaveat = `<p class="hc-con"><b>SIZE NOTE ·</b> At ~${rpEst.toFixed(1)} R☉ the transiting body would be a low-mass star, not a planet, if the host radius is right.</p>`;
            }
          }
        }
        el.caseHypCard.innerHTML = `
          <p class="hc-pro"><b>FOR ·</b> ${escHtml(m.pro_en || 'Matches part of the observed light curve.')}</p>
          <p class="hc-con"><b>AGAINST ·</b> ${escHtml(m.contra_en || 'Requires follow-up spectroscopy or photometry.')}</p>
          ${sizeCaveat}
        `;
        el.caseHypCard.hidden = false;
      } else {
        el.caseHypCard.hidden = true;
      }
      el.caseStageLabel.textContent = activeModelOverride
        ? `Illustrative hypothesis · ${MODEL_LABELS[activeModelOverride] || activeModelOverride}`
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
      ['Distance', caseObj.distLabel],
      ['Parallax (raw)', plxStr],
      [`RA / Dec (J${caseObj.ref_epoch || 2017.5})`, `${fmt(caseObj.ra_deg, 5)}°, ${(Number.isFinite(caseObj.dec_deg) && caseObj.dec_deg >= 0) ? '+' : ''}${fmt(caseObj.dec_deg, 5)}°`],
      ['Galactic (l, b)', `l ${fmt(caseObj.gal_l, 2)}°, b ${(Number.isFinite(caseObj.gal_b) && caseObj.gal_b >= 0) ? '+' : ''}${fmt(caseObj.gal_b, 2)}°`],
      ['Proper motion', pmStr],
      ['G / BP-RP (obs.)', `${fmt(caseObj.g_mag, 2)} / ${fmt(caseObj.bp_rp, 2)}`],
      ['M_G (obs.)', caseObj.distUncertain ? 'suppressed' : fmt(caseObj.abs_g, 2)],
      ...(() => {
        if (!Number.isFinite(caseObj.bp_rp)) return [];
        const p = estimateStarPhysics(caseObj);
        return [
          ['Apparent class', `${p.fullCategory} · ~${p.teff.toLocaleString('en-US')} K`],
          ['Approx. radius', p.sizeKnown ? `${formatRadiusShort(p.rSun).replace('×', '')} R☉ (not dust-corr.)` : 'suppressed (uncertain dist.)']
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
    el.caseDiagGrid.innerHTML = rows.map(([k, v]) => `<div class="sg-item"><span class="sg-lbl">${escHtml(k)}</span><span class="sg-val">${escHtml(v)}</span></div>`).join('');
    if (el.caseDistNote) {
      el.caseDistNote.textContent = caseObj.distNote || '';
      el.caseDistNote.hidden = !caseObj.distNote;
    }
    if (el.caseGateNote) {
      const gm = caseObj.g_mag;
      if (Number.isFinite(gm) && gm >= 9.5 && gm <= 13.6) {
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
      g_mag: c.g_mag, bp_rp: c.bp_rp, abs_g: c.distUncertain ? null : c.abs_g,
      stage_type: c.stageType, colour_badge: c.colour_badge,
      showcase_group: c.showcase_group, ztf_eb_badge: !!c.ztf_eb_badge,
      artefact_mechanism: c.artefact_mechanism || '',
      consensus: c.consensus, pixel_verdict: c.pixel_verdict, pixel_note_en: c.pixel_note_en,
      lay_hook_en: c.lay_hook_en, falsification_en: c.falsification_en,
      post_cutoff_note_en: c.post_cutoff_note_en || '',
      repeat_window: c.repeat_window, competing_models: c.competing_models,
      diagnostics: { ruwe: c.ruwe, ipd_multi: c.ipd_multi, ccd_ratio: c.ccd_ratio, al_off_z: c.al_off_z, nn_sep: c.nn_sep, nn_dg: c.nn_dg, n_ang_10deg: c.n_ang_10deg, test1a_res: c.test1a_res, triage_flags: c.triage_flags, gaia_and_vsx_flags: c.gaia_and_vsx_flags },
      lightcurve_gaia_dr4: real ? {
        t_origin: 'BJD(TCB) - 2455197.5',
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
      ztf_dr24: ztfOverlays?.[sid] ? { status: ztfOverlays[sid].status, period_d: ztfOverlays[sid].period_d, summary: ztfOverlays[sid].summary, n_raw: ztfOverlays[sid].n_raw } : null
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
      el.lcCaption.textContent = 'Loading full Gaia DR4 brightness measurements...';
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
    const ztfTxt = hasZtf ? ' Green/coral = ZTF (to 2025).' : '';
    el.lcCaption.textContent = real.isCompact
      ? `${ratePrefix}${real.t_day.length} Gaia visits; amber = flagged.${ztfTxt}`
      : `${ratePrefix}5.5 yr Gaia DR4 · Amber = flagged.${ztfTxt}`;
  }

  el.btnLcZtf?.addEventListener('click', async () => {
    if (!currentCase?.hasZtfOverlay) return;
    ztfOverlayOn = !ztfOverlayOn;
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

  function showCase(caseObj, { fromFilm = false, returnLabel = 'Star Map' } = {}) {
    hideNebulaCard();
    currentCase = caseObj;
    activeModelOverride = null;
    // Sync guided tour step if user navigated directly into another star
    if (activeTourIdx >= 0 && GUIDED_TOUR_10[activeTourIdx]?.sid !== String(caseObj.source_id || caseObj.id)) {
      activeTourIdx = GUIDED_TOUR_10.findIndex(s => s.sid === String(caseObj.source_id || caseObj.id));
    }
    updateTourBar();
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
    const navList = visibleList.some(c => c.id === caseObj.id) ? visibleList : allStars;
    currentCaseIdx = navList.findIndex(c => c.id === caseObj.id);
    caseRateNote = '';
    const defaultZoom = !fromFilm && !caseObj.isContext && !caseObj.is_artefact && caseObj.stageType !== 'instrument-artefact';
    lcZoomed = defaultZoom;
    if (el.btnLcZoom) {
      el.btnLcZoom.classList.toggle('is-on', lcZoomed);
      el.btnLcZoom.textContent = lcZoomed ? 'Full' : 'Zoom';
    }
    el.caseDrawer.hidden = false;
    el.btnCloseCaseLabel.textContent = fromFilm ? 'Explore' : returnLabel;
    el.btnCloseCase.title = fromFilm ? 'Explore Star Map' : `Back to ${returnLabel} (Esc)`;
    if (!fromFilm) {
      const fromFree = returnLabel === 'Free Flight';
      lastModeState = { mode: 'case', inCase: true, fromFilm: false, fromFree };
      syncModeButtons();
    }
    if (el.btnFlySolar) el.btnFlySolar.hidden = !((caseObj.isHome || caseObj.isAlphaCen) && !fromFilm);
    if (el.btnVisitAlphaCen) el.btnVisitAlphaCen.hidden = !(caseObj.isHome && !fromFilm);
    if (el.acFocusWrap) {
      el.acFocusWrap.hidden = !caseObj.isAlphaCen;
      activeAcPaused = false;
      setAlphaCenFocus('full');
    }
    if (el.giantsWrap) {
      const isG = !!caseObj.isScaleGiants;
      el.giantsWrap.hidden = !isG;
      if (isG) {
        activeGiantTier = 'all';
        for (const x of (el.giantsTierRow?.querySelectorAll('[data-gtier]') || [])) x.classList.toggle('is-active', x.dataset.gtier === 'all');
        renderGiantsCard(caseObj.initialGiantId || 'stephenson2_18');
      } else {
        renderGiantsCard('');
      }
      updateCaseStarFilterVisibility(fromFilm);
      syncStarFilterUi();
    }
    hrDiagram.setActive(caseObj.id);

    const isCtx = !!caseObj.isContext;
    const pill = el.caseStatusPill;
    pill.classList.remove('is-art', 'is-exo', 'is-ctx', 'is-home');
    pill.textContent = caseObj.statusBadge || 'CANDIDATE';
    if (caseObj.isHome) pill.classList.add('is-home');
    else if (isCtx) pill.classList.add('is-ctx');
    else if (caseObj.is_artefact || caseObj.stageType === 'instrument-artefact' || caseObj.stageType === 'artefact-epsl') pill.classList.add('is-art');
    else if (caseObj.showcase_group === 'known_ref' || caseObj.is_known_633 || caseObj.ztf_eb_badge) pill.classList.add('is-exo');

    if (el.casePubId) el.casePubId.textContent = caseObj.publicId || caseObj.id || '';
    el.caseId.textContent = caseObj.publicId || caseObj.id;
    if (el.btnCopyId) {
      el.btnCopyId.hidden = !caseObj.source_id;
      el.btnCopyId.textContent = 'Copy ID';
    }
    el.caseClass.textContent = caseObj.classLabel || '';
    el.caseName.textContent = caseObj.shortName;
    el.caseStageLabel.textContent = STAGE_LABELS[caseObj.stageType] || caseObj.stageLabel || '';
    el.caseMetric.textContent = caseObj.headlineMetric;
    el.caseMetricUnit.textContent = caseObj.headlineUnit;
    renderCaseBadges(caseObj);

    if (el.caseExtLinks) {
      const html = buildExtLinksHtml(caseObj, isCtx);
      el.caseExtLinks.innerHTML = html;
      el.caseExtLinks.hidden = !html;
    }

    if (el.caseLcBox) el.caseLcBox.hidden = isCtx;
    if (el.caseMetaBlock) el.caseMetaBlock.hidden = isCtx;
    if (el.caseTabs) el.caseTabs.hidden = isCtx || fromFilm;
    if (el.caseTechAcc) el.caseTechAcc.hidden = !isCtx;
    if (el.caseStatsAcc) el.caseStatsAcc.hidden = !isCtx || !!caseObj.isScaleGiants;
    setDrawerTab('story');

    if (isCtx) {
      if (el.caseEvidenceStrip) el.caseEvidenceStrip.hidden = true;
      if (el.caseRepeatBox) el.caseRepeatBox.hidden = true;
      if (el.caseHypAcc) el.caseHypAcc.hidden = true;
      hideMorphDock();
      if (el.caseSummaryBlock) el.caseSummaryBlock.hidden = false;
      if (el.caseHypBlock) el.caseHypBlock.hidden = false;
      const isHome = !!caseObj.isHome;
      if (isHome && el.caseExtLinks) { el.caseExtLinks.innerHTML = ''; el.caseExtLinks.hidden = true; }
      const stats = isHome
        ? [
            ['Distance', caseObj.distLabel],
            ['Galactic radius', caseObj.galRadiusLabel || '~26,500 ly (Orion Spur)'],
            ['Spectral type', caseObj.spectralLabel || 'G2V · ~5,772 K'],
            ['Mass', caseObj.massLabel || '1.00 M☉'],
            ['System', caseObj.companionLabel || '8 planets (Earth at 1 AU)'],
            ['Dataset status', 'NOT in catalogue']
          ]
        : [
            ['Distance', caseObj.distLabel],
            ['Mass (published)', caseObj.massLabel || 'n/a'],
            ['RA / Dec (ICRS)', Number.isFinite(caseObj.ra_deg) ? `${caseObj.ra_deg.toFixed(4)}°, ${caseObj.dec_deg >= 0 ? '+' : ''}${Number(caseObj.dec_deg).toFixed(4)}°` : 'All-sky comparator'],
            ['Galactic (l, b)', Number.isFinite(caseObj.gal_l) ? `l ${caseObj.gal_l.toFixed(2)}°, b ${caseObj.gal_b >= 0 ? '+' : ''}${Number(caseObj.gal_b).toFixed(2)}°` : 'Multiple objects'],
            ['Companion', caseObj.companionLabel || 'n/a'],
            ['Dataset status', 'NOT in catalogue']
          ];
      el.caseStats.innerHTML = stats.map(([k, v]) => `<div class="sg-item"><span class="sg-lbl">${k}</span><span class="sg-val">${v}</span></div>`).join('');
      if (el.caseTests) { el.caseTests.innerHTML = ''; el.caseTests.hidden = true; }
      if (el.caseTestsWrap) el.caseTestsWrap.hidden = true;
      if (el.caseStatsAcc) el.caseStatsAcc.open = true;
      if (el.btnReplayCase) el.btnReplayCase.hidden = true;
      if (el.caseModelsBlock) el.caseModelsBlock.hidden = true;
      if (el.caseSummaryHead) el.caseSummaryHead.textContent = isHome ? 'Our Home Star' : caseObj.isAlphaCen ? 'The Triple System' : 'Published Reference';
      if (el.caseHypHead) el.caseHypHead.textContent = isHome ? 'Physical Profile' : caseObj.isAlphaCen ? 'Reading the Orbits' : 'Visualized Hypothesis';
      el.caseSummary.textContent = caseObj.summary;
      el.caseHypothesis.textContent = caseObj.hypothesis;
      el.caseCaveat.textContent = caseObj.caveat;
      el.caseCounter.textContent = isHome ? 'Home' : 'Context';
      el.caseDrawer.querySelector('.drawer-scroll').scrollTop = 0;
      return;
    }

    const real = resolveLc(caseObj);
    const hasRealLc = !!(real && real.t_day?.length > 0);
    if (el.btnLcZoom) el.btnLcZoom.hidden = !hasRealLc;
    updateLcCaption(caseObj, real);
    el.btnRawPng.hidden = !availableFigs.has(caseObj.id);

    if (el.btnReplayCase) {
      el.btnReplayCase.hidden = !!fromFilm || !narration.caseCues?.[caseObj.id];
    }

    renderEvidenceStrip(caseObj);
    if (el.caseSummaryHead) el.caseSummaryHead.textContent = caseObj.isShowcase ? 'Why It Stands Out' : 'What Gaia Measured';
    const storyText = caseObj.lay_hook_en || caseObj.summary || 'Full Gaia DR4 light curve available above; see two-model notes and diagnostics in the Data tab.';
    el.caseSummary.textContent = storyText;
    if (el.caseSummaryBlock) el.caseSummaryBlock.hidden = false;

    const refuteText = caseObj.falsification_en || '';
    if (el.caseHypHead) el.caseHypHead.textContent = 'What Would Refute This?';
    el.caseHypothesis.textContent = refuteText;
    if (el.caseHypBlock) el.caseHypBlock.hidden = !refuteText;

    renderRepeatWindow(caseObj);
    renderWhatCouldThisBe(caseObj, fromFilm);
    renderDataPane(caseObj, real);

    const isAllFallback = navList === allStars && visibleList.length > 0 && visibleList.length < allStars.length;
    el.caseCounter.textContent = currentCaseIdx >= 0
      ? `${(currentCaseIdx + 1).toLocaleString('en-US')} / ${navList.length.toLocaleString('en-US')}${isAllFallback ? ' (all)' : ''}`
      : 'Outside filter';
    el.caseDrawer.querySelector('.drawer-scroll').scrollTop = 0;

    for (const r of el.caseList.querySelectorAll('.case-row')) {
      r.classList.toggle('is-active', r.dataset.id === caseObj.id);
    }
  }

  function hideCase() {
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
  const _activeCtxSet = new Set();
  const _placedPins = [];
  const _activeSolarSet = new Set();
  const _placedSolar = [];
  const _activeEarthSet = new Set();
  syncMissionTray();
  let dockCollapsed = false;

  // Projected 3D star callout pins (+ separate ESA Context landmark pins) with panel safe areas
  function updatePins(projected, sunProj, { visible = false, activeId = null, mode = 'map', contextPins = [], mapDist = 1.8 } = {}) {
    const show = visible && (mode !== 'free' || freeLabelsVisible);
    el.starPins.style.display = show ? 'block' : 'none';
    if (!show) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    const blocked = [];
    if (mode === 'map' && !dockCollapsed && el.mapDock && !el.mapDock.hidden) {
      blocked.push(el.mapDock.getBoundingClientRect());
    }
    if (mode === 'map' && el.hrPanel && !el.hrPanel.hidden) {
      blocked.push(el.hrPanel.getBoundingClientRect());
    }
    if (mode === 'map' && el.nebulaCard && !el.nebulaCard.hidden) {
      blocked.push(el.nebulaCard.getBoundingClientRect());
    }
    if (mode === 'free' && freeTutEl && !freeTutEl.hidden) {
      blocked.push(freeTutEl.getBoundingClientRect());
    }
    if (el.solarCard && !el.solarCard.hidden) {
      blocked.push(el.solarCard.getBoundingClientRect());
    }
    const isBlocked = (x, y, estW = 148) => {
      if (x < 16 || x + estW > vw - 16 || y < 68 || y > vh - (mode === 'free' ? 112 : 44)) return true;
      const rx0 = x + 6, rx1 = x + estW, ry0 = y - 12, ry1 = y + 12;
      for (const b of blocked) {
        if (rx1 > b.left - 10 && rx0 < b.right + 10 && ry1 > b.top - 8 && ry0 < b.bottom + 8) return true;
      }
      return false;
    };

    if (!sunPin) {
      sunPin = document.createElement('button');
      sunPin.type = 'button';
      sunPin.className = 'star-pin is-sun';
      sunPin.innerHTML = 'SUN <span>Solar System · 26.5 kly</span>';
      sunPin.title = 'The Sun (Sol) · Click or scroll in to jump into our Solar System';
      sunPin.addEventListener('click', ev => { ev.stopPropagation(); callbacks.onWarpToCase('SUN'); });
      el.starPins.appendChild(sunPin);
    }
    const placed = _placedPins;
    placed.length = 0;
    if (sunProj?.visible && !isBlocked(sunProj.x, sunProj.y, 146)) {
      sunPin.style.display = 'inline-flex';
      sunPin.style.left = `${sunProj.x.toFixed(1)}px`;
      sunPin.style.top = `${sunProj.y.toFixed(1)}px`;
      placed.push({ x: sunProj.x, y: sunProj.y, w: 146 });
      if (!alphaCenPin) {
        alphaCenPin = document.createElement('button');
        alphaCenPin.type = 'button';
        alphaCenPin.className = 'star-pin is-sun is-ac';
        alphaCenPin.innerHTML = 'α Cen <span>Proxima · 4.37 ly</span>';
        alphaCenPin.title = 'Alpha Centauri A, B & Proxima Centauri (4.37 ly, closest star system)';
        alphaCenPin.addEventListener('click', ev => { ev.stopPropagation(); callbacks.onWarpToCase('ALPHA_CEN'); });
        el.starPins.appendChild(alphaCenPin);
      }
      if (mapDist < 2.15 && !isBlocked(sunProj.x, sunProj.y + 23, 142)) {
        alphaCenPin.style.display = 'inline-flex';
        alphaCenPin.style.left = `${sunProj.x.toFixed(1)}px`;
        alphaCenPin.style.top = `${(sunProj.y + 23).toFixed(1)}px`;
        placed.push({ x: sunProj.x, y: sunProj.y + 23, w: 142 });
      } else {
        alphaCenPin.style.display = 'none';
      }
    } else {
      sunPin.style.display = 'none';
      if (alphaCenPin) alphaCenPin.style.display = 'none';
    }

    const overlapsPlaced = (x, y, w = 146) => {
      for (const q of placed) {
        const minDx = (x >= q.x ? q.w : w) + 10;
        if (Math.abs(x - q.x) < minDx && Math.abs(y - q.y) < 26) return true;
      }
      return false;
    };

    // Separate ESA/NASA Context landmark pins (Sgr A*, Gaia BH1-BH26, galaxies, 10 nebulae).
    // Prioritize Sgr A*, headline BHs & close objects so 27 BHs never bury the Milky Way in text labels
    // (all 27 glowing Einstein-ring markers remain visible, hoverable, and clickable in 3D).
    const activeCtx = _activeCtxSet;
    activeCtx.clear();
    const ctxSorted = contextPins.length > 1
      ? [...contextPins].sort((a, b) => {
          const prio = (cp) => {
            if (cp.id === 'SGR_A') return 0;
            if (cp.lm.kind === 'giant') return 0.8;
            if (cp.lm.kind === 'cluster') return 1;
            if (cp.lm.kind === 'black-hole' && cp.lm.featuredBh) return 1;
            if (cp.lm.kind === 'nebula' && cp.depth < (cp.lm.viewDist || 0.05) * 3.0) return 0;
            if (cp.id === 'LMC' || cp.id === 'SMC') return 1.5;
            if (cp.lm.kind === 'galaxy') return 2;
            if (cp.lm.kind === 'black-hole') return 3;
            return 4;
          };
          return prio(a) - prio(b) || (a.depth || 9) - (b.depth || 9);
        })
      : contextPins;
    const maxBhPins = mapDist < 0.45 ? 16 : mapDist < 1.1 ? 10 : 7;
    const maxNebPins = mapDist < 0.55 ? 8 : 5;
    let bhShown = 0;
    let nebShown = 0;
    for (const cp of ctxSorted) {
      if (!cp.visible) continue;
      const isBh = cp.lm.kind === 'black-hole';
      const isNeb = cp.lm.kind === 'nebula';
      const isGal = cp.lm.kind === 'galaxy';
      const isCluster = cp.lm.kind === 'cluster';
      const isSat = cp.id === 'LMC' || cp.id === 'SMC';
      const isLabelOnly = !!cp.lm.nonClickable;
      const isCloseNeb = isNeb && cp.depth < (cp.lm.viewDist || 0.05) * 2.15;
      if (isBh && bhShown >= maxBhPins && cp.id !== activeId) continue;
      if (isNeb && !isCloseNeb && nebShown >= maxNebPins && cp.id !== activeId) continue;
      let node = ctxPinNodes.get(cp.id);
      if (!node) {
        node = document.createElement(cp.lm.nonClickable ? 'span' : 'button');
        node.className = isCluster
          ? 'star-pin is-ctx is-cluster'
          : cp.lm.kind === 'giant'
            ? 'star-pin is-giant'
            : isNeb
              ? 'star-pin is-ctx is-neb'
              : isGal
                ? 'star-pin is-ctx is-gal'
                : 'star-pin is-ctx';
        if (cp.lm.nonClickable) {
          node.classList.add('is-label-only');
        } else {
          node.addEventListener('click', ev => {
            if (node.classList.contains('is-label-only')) return;
            ev.stopPropagation();
            const targetId = node.dataset.pinId;
            if (targetId) callbacks.onWarpToCase(targetId);
          });
        }
        el.starPins.appendChild(node);
        ctxPinNodes.set(cp.id, node);
      }
      node.dataset.pinId = cp.id;
      node.classList.toggle('is-label-only', isLabelOnly);
      const labelMain = isSat
        ? cp.lm.publicId
        : cp.id === 'M31'
          ? 'Andromeda (M31)'
          : cp.lm.shortId;
      const labelSub = (isSat || cp.id === 'M31')
        ? `~${cp.lm.headlineMetric}`
        : cp.lm.headlineMetric;
      const labelKey = `${labelMain}|${labelSub}`;
      if (node.dataset.labelKey !== labelKey) {
        node.dataset.labelKey = labelKey;
        node.innerHTML = `${labelMain} <span>${labelSub}</span>`;
        node.title = isCluster
          ? `${cp.lm.publicId} · ${cp.lm.shortName || ''} (illustrative cosmic-web scale)`
          : isNeb
            ? `${cp.lm.publicId} (${cp.lm.credit} · not in dataset)`
            : `${cp.lm.publicId} · ${cp.lm.shortName || ''} (ESA context, not in dataset)`;
      }
      const nebScale = Math.max(0.7, Math.min(1.35, vh / 720));
      const px = isCloseNeb ? Math.min(vw - 156, cp.x + 88 * nebScale) : cp.x;
      const py = isCloseNeb ? Math.min(vh - 48, cp.y + 112 * nebScale) : cp.y;
      const estW = isBh
        ? 124
        : (isCluster || cp.lm.kind === 'giant')
          ? Math.min(280, 68 + labelMain.length * 7.2 + labelSub.length * 5.2)
          : (isSat || cp.id === 'M31')
            ? Math.min(260, 64 + labelMain.length * 6.8 + labelSub.length * 5.2)
            : 136;
      if (!isBlocked(px, py, estW) && !overlapsPlaced(px, py, estW)) {
        node.style.display = 'inline-flex';
        node.style.left = `${px.toFixed(1)}px`;
        node.style.top = `${py.toFixed(1)}px`;
        placed.push({ x: px, y: py, w: estW });
        activeCtx.add(cp.id);
        if (isBh) bhShown++;
        else if (isNeb) nebShown++;
      }
    }
    for (const [id, node] of ctxPinNodes.entries()) {
      if (!activeCtx.has(id)) node.style.display = 'none';
    }

    // Prioritize featured showcase stars, then clean-410, then nearest.
    // Lazily create DOM nodes ONLY for winning visible pins so All 1,915 never spawns 1,915 buttons!
    const sorted = [...projected].sort((a, b) =>
      (b.id === activeId ? 1 : 0) - (a.id === activeId ? 1 : 0) ||
      (b.caseObj.isShowcase ? 1 : 0) - (a.caseObj.isShowcase ? 1 : 0) ||
      (b.caseObj.in_417_clean ? 1 : 0) - (a.caseObj.in_417_clean ? 1 : 0) ||
      (a.depth || 9) - (b.depth || 9)
    );
    const maxPins = mode === 'free' ? 7 : 10;
    let shownCount = 0;
    const activePinIds = new Set();
    const shortPinTitle = (c) => {
      if (c.isShowcase && c.shortName) {
        const clean = c.shortName.replace(/^The\s+/i, '');
        return clean.length > 22 ? clean.slice(0, 21).replace(/[\s'"]+$/, '') + '…' : clean;
      }
      return c.shortId || c.id;
    };
    const signedMetric = (c) => {
      const m = String(c.headlineMetric || '');
      if (!m || m.startsWith('+') || m.startsWith('-') || c.event_sign === 'brightening' || m === 'See curve') return m;
      return '-' + m;
    };
    for (const p of sorted) {
      if (shownCount >= maxPins && p.id !== activeId) break;
      if (!p.visible) continue;
      if (mode === 'map' && activeThemeFilter !== 'all' && !matchesTheme(p.caseObj, activeThemeFilter)) continue;
      // Keep artefact callout text off the Default 426 map so +37.5%/-6.2% lessons aren't mistaken for real events
      // (their 3D marker dots remain clickable, and callouts appear tagged ARTEFACT in Featured / Artefacts / All).
      const isArt = !!(p.caseObj.is_artefact || p.caseObj.showcase_group === 'artefact_lesson');
      if (mode === 'map' && activeLayerFilter === 'default426' && isArt && p.id !== activeId) continue;
      const lbl = shortPinTitle(p.caseObj);
      const met = signedMetric(p.caseObj);
      const estW = Math.min(248, Math.max(122, lbl.length * 6.6 + met.length * 6.5 + (isArt ? 90 : 34)));
      if (isBlocked(p.x, p.y, estW)) continue;
      if (p.id !== activeId && overlapsPlaced(p.x, p.y, estW)) continue;
      let node = pinNodes.get(p.id);
      if (!node) {
        node = document.createElement('button');
        node.className = 'star-pin'
          + (isArt ? ' is-art' : '')
          + ((p.caseObj.is_known_633 || p.caseObj.showcase_group === 'known_ref') ? ' is-exo' : '');
        const artTag = isArt ? '<em class="pin-art-tag">ARTEFACT</em> ' : '';
        node.innerHTML = `${artTag}${escHtml(lbl)} <span>${escHtml(met)}</span>`;
        node.title = `${p.caseObj.shortName || ''} · ${p.caseObj.publicId || p.id}`;
        node.addEventListener('click', ev => {
          ev.stopPropagation();
          const targetId = node.dataset.pinId;
          if (targetId) callbacks.onWarpToCase(targetId);
        });
        el.starPins.appendChild(node);
        pinNodes.set(p.id, node);
      }
      node.dataset.pinId = p.id;
      node.style.display = 'inline-flex';
      node.style.left = `${p.x.toFixed(1)}px`;
      node.style.top = `${p.y.toFixed(1)}px`;
      node.classList.toggle('is-active', p.id === activeId);
      placed.push({ x: p.x, y: p.y, w: estW });
      activePinIds.add(p.id);
      shownCount++;
    }
    for (const [id, node] of pinNodes.entries()) {
      if (!activePinIds.has(id)) node.style.display = 'none';
    }
  }

  // Projected 3D Solar System planet & moon callout pins (clickable smooth glide in Free Flight)
  const solarPinNodes = new Map();
  function updateSolarPins(labels, { visible = false, force = false } = {}) {
    if (!el.solarPins) return;
    const show = visible && (force || freeLabelsVisible) && Array.isArray(labels) && labels.length > 0;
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
    if (el.solarCard && !el.solarCard.hidden) avoidRects.push(el.solarCard.getBoundingClientRect());
    if (el.caseDrawer && !el.caseDrawer.hidden) avoidRects.push(el.caseDrawer.getBoundingClientRect());
    const hitsAvoid = (x, y, w) => avoidRects.some(r => x + w > r.left - 8 && x < r.right + 8 && y + 18 > r.top - 8 && y < r.bottom + 8);
    // Keep labels clear of the real Free-Flight dock height (1-3 rows, tutorial) instead of a fixed guess
    const fbRect = (el.freeBar && !el.freeBar.hidden) ? el.freeBar.getBoundingClientRect() : null;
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
      const subLen = lb.kind === 'moon' ? 0 : (lb.sub?.length || 0);
      const estW = Math.ceil(lb.name.length * 7.6 + (subLen ? subLen * 6.5 + 12 : 0) + 34);
      if (lb.y < 58 || lb.y > maxY) continue;
      const flippedX = lb.x - estW - 10;
      let px = lb.x, py = lb.y, ok = false;
      const canNudge = lb.kind === 'planet' || lb.kind === 'comet';
      const candidates = canNudge
        ? [[lb.x, lb.y], [flippedX, lb.y], [lb.x, lb.y + 20], [flippedX, lb.y + 20], [lb.x, lb.y - 20], [flippedX, lb.y - 20]]
        : [[lb.x, lb.y], [flippedX, lb.y]];
      for (const [cx, cy] of candidates) {
        if (fitsAt(cx, cy, estW)) { px = cx; py = cy; ok = true; break; }
      }
      if (!ok) continue;
      let node = solarPinNodes.get(lb.id);
      const pinCls = 'star-pin ' + (lb.kind === 'sun' ? 'is-sun' : lb.kind === 'comet' ? 'is-comet' : lb.kind === 'moon' ? 'is-moon' : lb.kind === 'mission' ? 'is-mission' : 'is-planet');
      const pinSig = `${lb.kind}|${lb.name}|${lb.sub || ''}`;
      if (!node) {
        node = document.createElement('button');
        node.type = 'button';
        node.addEventListener('click', ev => {
          ev.stopPropagation();
          const sk = node.dataset.stopKey || lb.stopKey;
          if (!sk) return;
          callbacks.onUiSfx?.('filter');
          callbacks.onFreeStop(sk);
        });
        el.solarPins.appendChild(node);
        solarPinNodes.set(lb.id, node);
      }
      if (node.dataset.pinSig !== pinSig) {
        node.dataset.pinSig = pinSig;
        node.className = pinCls;
        node.innerHTML = `${lb.name} <span>${lb.sub || ''}</span>`;
        node.title = lb.stopKey
          ? (lb.kind === 'moon' ? `Fly to ${lb.name} (moon of ${lb.sub})` : `Fly to ${lb.name} (${lb.sub || ''})`)
          : `${lb.name}${lb.sub ? ' - ' + lb.sub : ''}`;
      }
      node.dataset.stopKey = lb.stopKey;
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
  el.seek.addEventListener('input', () => callbacks.onSeek(parseFloat(el.seek.value)));
  // The rail value moves in 0.25 s steps; keyboard focus syncs it to the exact time so arrow keys step
  // from there. A pointer press sets the value itself, so its focus must not move the thumb back.
  let seekByPointer = false;
  el.seek.addEventListener('pointerdown', () => { seekByPointer = true; setTimeout(() => { seekByPointer = false; }, 0); }, { passive: true });
  el.seek.addEventListener('focus', () => {
    if (seekByPointer) return;
    lastSeekV = lastTimelineTime.toFixed(2);
    el.seek.value = lastSeekV;
  });
  const rates = [1, 1.5, 2];
  let rateIdx = 0;
  el.btnRate.addEventListener('click', () => {
    rateIdx = (rateIdx + 1) % rates.length;
    el.btnRate.textContent = `${rates[rateIdx]}×`;
    callbacks.onRate(rates[rateIdx]);
  });

  let currentEdition = 'story';
  let lastModeState = { mode: 'film', inCase: false, fromFilm: false, fromFree: false };
  const syncModeButtons = () => {
    const { mode, inCase, fromFilm, fromFree } = lastModeState;
    const isFilmActive = mode === 'film' || (inCase && fromFilm);
    const onStory = isFilmActive && currentEdition === 'story';
    const onDeep = isFilmActive && currentEdition === 'deep';
    const onMap = mode === 'map' || (inCase && !fromFilm && !fromFree);
    const onFree = mode === 'free' || (inCase && !fromFilm && fromFree);
    el.modeFilm?.classList.toggle('is-active', onStory);
    el.modeFilm?.setAttribute('aria-pressed', String(onStory));
    el.modeDeep?.classList.toggle('is-active', onDeep);
    el.modeDeep?.setAttribute('aria-pressed', String(onDeep));
    el.modeMap?.classList.toggle('is-active', onMap);
    el.modeMap?.setAttribute('aria-pressed', String(onMap));
    el.modeFree?.classList.toggle('is-active', onFree);
    el.modeFree?.setAttribute('aria-pressed', String(onFree));
  };
  // Deep Dive entry points ship hidden in index.html and only appear when the feature is on.
  if (FEATURES.deepDive) {
    if (el.modeDeep) el.modeDeep.hidden = false;
    const toastDeep = $('btnToastDeep');
    if (toastDeep) toastDeep.hidden = false;
  }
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
  el.modeMap.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); callbacks.onSetMode('map'); });
  el.modeFree.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); callbacks.onSetMode('free'); });

  const btnGateCc = $('btnGateCc');
  const setCaptionsEnabled = (flag) => {
    const on = !!flag;
    document.body.classList.toggle('cc-off', !on);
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
    el.btnSound.setAttribute('aria-pressed', String(on));
    el.btnSound.classList.toggle('is-on', on);
    if (apMaster) apMaster.checked = on;
    if (audioPopover) audioPopover.classList.toggle('is-muted', !on);
    const vp = Math.round((mix.voice ?? 1) * 100);
    const mp = Math.round((mix.music ?? 0.78) * 100);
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
    if (el.clockEnd) {
      el.clockEnd.dataset.voiceOn = (on && mix.voiceEnabled !== false) ? '1' : '0';
      el.clockEnd.textContent = (on && mix.voiceEnabled !== false)
        ? (currentEdition === 'deep' ? '~7:35' : '~8:10')
        : formatClock(duration);
      el.clockEnd.title = (on && mix.voiceEnabled !== false)
        ? 'Approx. narrated runtime (timeline coordinates stay 0:00 to 4:30)'
        : 'Timeline duration';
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
    setAudioPopover(audioPopover?.hidden);
  });
  audioPopover?.addEventListener('click', ev => ev.stopPropagation());
  document.addEventListener('click', () => { if (audioPopover && !audioPopover.hidden) setAudioPopover(false); });
  apMaster?.addEventListener('change', async () => {
    const on = await callbacks.onSetSound?.(apMaster.checked);
    syncAudioUi({ ...(callbacks.onGetAudioMix?.() || {}), enabled: !!on });
  });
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

  // Story vs Deep Dive edition sync (top mode switcher + any legacy .edition-switch buttons)
  const applyEditionUi = (ed) => {
    currentEdition = ed === 'deep' && FEATURES.deepDive ? 'deep' : 'story';
    syncModeButtons();
    for (const btn of document.querySelectorAll('.edition-switch .ed-btn')) {
      const on = btn.dataset.edition === currentEdition;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    const activeAct = narration.acts.find(a => a.id === activeActId);
    if (activeAct && el.chapterLead) {
      el.chapterLead.textContent = (currentEdition === 'story' && activeAct.leadStory) ? activeAct.leadStory : activeAct.lead;
    }
    if (el.clockEnd && el.clockEnd.dataset.voiceOn === '1') {
      el.clockEnd.textContent = currentEdition === 'deep' ? '~7:35' : '~8:10';
    }
  };
  for (const btn of document.querySelectorAll('.edition-switch .ed-btn')) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.edition === 'deep' && FEATURES.deepDive ? 'deep' : 'story';
      if (next === currentEdition) return;
      callbacks.onUiSfx?.('filter');
      applyEditionUi(next);
      callbacks.onSetEdition?.(next);
    });
  }

  // Start Gate (two modes: Story & Explore, plus Explore start point, Sound/Captions/Fullscreen pills & preload bar)
  const startGate = $('startGate');
  const closeStartGate = () => {
    if (startGate) { startGate.classList.remove('is-visible'); startGate.hidden = true; }
    document.body.classList.remove('has-gate');
  };
  const gatePrepWrap = $('gatePrepWrap');
  const gatePrepFill = $('gatePrepFill');
  const gatePrep = $('gatePrep');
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
  });
  const startStoryFromGate = async () => {
    if (startGate?.classList.contains('is-preparing')) return;
    const holding = !!callbacks.isStartPending?.();
    if (holding && startGate) {
      startGate.classList.add('is-preparing');
      if (gatePrepWrap) gatePrepWrap.hidden = false;
    } else {
      closeStartGate();
    }
    await callbacks.onStartExperience?.(gateSoundOn);
    if (holding) {
      startGate?.classList.remove('is-preparing');
      closeStartGate();
    }
    syncAudioUi(callbacks.onGetAudioMix?.());
  };
  const startExploreFromGate = async () => {
    if (startGate?.classList.contains('is-preparing')) return;
    closeStartGate();
    await callbacks.onStartExplore?.('observable', gateSoundOn);
    syncAudioUi(callbacks.onGetAudioMix?.());
  };
  $('btnStartStory')?.addEventListener('click', () => { void startStoryFromGate(); });
  $('btnStartExplore')?.addEventListener('click', () => { void startExploreFromGate(); });

  // Star Map dock collapse / expand
  const setDockCollapsed = (flag) => {
    dockCollapsed = !!flag;
    document.body.classList.toggle('dock-collapsed', dockCollapsed);
    if (document.body.classList.contains('in-map')) {
      el.mapDock.hidden = dockCollapsed;
      if (el.btnExpandDock) el.btnExpandDock.hidden = !dockCollapsed;
    }
  };
  el.btnCollapseDock?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); setDockCollapsed(true); });
  el.btnExpandDock?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); setDockCollapsed(false); });
  el.btnDockFilters?.addEventListener('click', () => {
    if (!el.dockMore) return;
    const open = el.dockMore.hidden;
    el.dockMore.hidden = !open;
    el.btnDockFilters.classList.toggle('is-active', open);
    el.btnDockFilters.setAttribute('aria-expanded', String(open));
    callbacks.onUiSfx?.('filter');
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
    if (ev.target?.closest?.('[data-open-projects]')) {
      ev.preventDefault();
      openMethodsDialog('m-projects');
    }
  });
  el.methodsDialog.addEventListener('close', () => el.freeBar?.removeAttribute('inert'));
  el.btnCloseMethods.addEventListener('click', () => el.methodsDialog.close());
  el.methodsDialog.addEventListener('click', ev => { if (ev.target === el.methodsDialog) el.methodsDialog.close(); });
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  };
  el.btnFull.addEventListener('click', toggleFullscreen);
  const btnGateFull = $('btnGateFull');
  if (btnGateFull && document.fullscreenEnabled === false) btnGateFull.hidden = true;
  btnGateFull?.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    if (!btnGateFull) return;
    const on = !!document.fullscreenElement;
    btnGateFull.classList.toggle('is-on', on);
    btnGateFull.setAttribute('aria-pressed', String(on));
    const sp = btnGateFull.querySelector('span');
    if (sp) sp.innerHTML = on ? 'Fullscreen: On' : 'Fullscreen <kbd>F</kbd>';
  });

  const onLayerPillClick = ev => {
    const btn = ev.target.closest('.f-pill[data-filter]');
    if (!btn) return;
    const key = btn.dataset.filter;
    const fObj = FILTER_BY_KEY.get(key);
    if (!fObj) return;
    activeLayerFilter = key;
    activeThemeFilter = 'all';
    for (const p of el.mapDock.querySelectorAll('.f-pill[data-filter]')) p.classList.toggle('is-active', p === btn);
    for (const p of el.themePills.querySelectorAll('.t-pill')) p.classList.toggle('is-active', p.dataset.theme === 'all');
    if (el.mapCount) el.mapCount.textContent = `${fObj.short} ${fObj.label.toLowerCase()} · 1,915 in 3D`;
    if (el.mapFilterNote) el.mapFilterNote.textContent = fObj.note;
    renderCaseList(el.caseSearch.value);
    callbacks.onUiSfx?.('filter');
    callbacks.onMapFilter(key);
  };
  el.filterPills.addEventListener('click', onLayerPillClick);
  el.filterPillsExtra?.addEventListener('click', onLayerPillClick);

  el.btnContextToggle?.addEventListener('click', () => {
    if (!el.ctxStrip) return;
    const open = el.ctxStrip.hidden;
    el.ctxStrip.hidden = !open;
    el.btnContextToggle.setAttribute('aria-expanded', String(open));
    callbacks.onUiSfx?.('filter');
  });
  el.chkCtx3d?.addEventListener('change', () => {
    const on = !!el.chkCtx3d.checked;
    el.btnContextToggle?.classList.toggle('is-active', on);
    el.btnContextToggle?.setAttribute('aria-pressed', String(on));
    callbacks.onUiSfx?.('filter');
    callbacks.onToggleContext?.(on);
  });
  el.btnWarpToggle?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    const on = !!callbacks.onToggleWarp?.();
    el.btnWarpToggle.classList.toggle('is-active', on);
    el.btnWarpToggle.setAttribute('aria-pressed', String(on));
  });
  if (el.ctxBhAll) {
    const bhs = ESA_CONTEXT.filter(x => x.kind === 'black-hole' && x.bhNum != null).sort((a, b) => a.bhNum - b.bhNum);
    el.ctxBhAll.innerHTML = bhs.map(b =>
      `<button class="ctx-btn is-bh" data-ctx="${b.id}" title="${b.publicId} · ${b.headlineMetric} · ${b.distLabel} · ${b.shortName}">BH${b.bhNum}</button>`
    ).join('');
  }
  $('dockQuick')?.addEventListener('click', ev => {
    const btn = ev.target.closest('button');
    if (!btn) return;
    callbacks.onUiSfx?.('filter');
    if (btn.id === 'btnQuickBhs') {
      if (el.ctxStrip) {
        const opening = el.ctxStrip.hidden;
        el.ctxStrip.hidden = false;
        el.btnContextToggle?.setAttribute('aria-expanded', 'true');
        const det = el.ctxBhAll?.closest('details');
        if (det) det.open = opening ? true : !det.open;
      }
      return;
    }
    if (btn.dataset.ctx) callbacks.onWarpToCase(btn.dataset.ctx);
  });
  el.ctxStrip?.addEventListener('click', ev => {
    const btn = ev.target.closest('.ctx-btn');
    if (btn?.dataset.ctx) callbacks.onWarpToCase(btn.dataset.ctx);
  });
  el.themePills?.addEventListener('click', ev => {
    const btn = ev.target.closest('.t-pill');
    if (!btn) return;
    activeThemeFilter = btn.dataset.theme || 'showcase';
    for (const p of el.themePills.querySelectorAll('.t-pill')) p.classList.toggle('is-active', p === btn);
    callbacks.onUiSfx?.('filter');
    renderCaseList(el.caseSearch.value);
  });
  el.btnHrToggle?.addEventListener('click', () => {
    const open = el.hrPanel.hidden;
    el.hrPanel.hidden = !open;
    el.btnHrToggle.classList.toggle('is-active', open);
    el.btnHrToggle.setAttribute('aria-pressed', String(open));
    if (open) {
      if (el.mapGuideToast) el.mapGuideToast.hidden = true;
      requestAnimationFrame(() => hrDiagram.draw());
    }
  });
  el.btnCloseHr?.addEventListener('click', () => {
    el.hrPanel.hidden = true;
    el.btnHrToggle?.classList.remove('is-active');
    el.btnHrToggle?.setAttribute('aria-pressed', 'false');
  });
  el.btnCopyId?.addEventListener('click', async () => {
    if (!currentCase?.source_id) return;
    try { await navigator.clipboard.writeText(currentCase.source_id); el.btnCopyId.textContent = 'Copied'; }
    catch { el.btnCopyId.textContent = currentCase.source_id.slice(-6); }
    setTimeout(() => { if (el.btnCopyId) el.btnCopyId.textContent = 'Copy ID'; }, 1400);
  });
  const setLcZoom = (next) => {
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
  el.caseSearch.addEventListener('input', () => renderCaseList(el.caseSearch.value));
  el.btnResetMap.addEventListener('click', () => callbacks.onMapCamera('overview'));
  el.btnTopMap?.addEventListener('click', () => callbacks.onMapCamera('top'));
  el.btnEdgeMap?.addEventListener('click', () => callbacks.onMapCamera('edge'));
  el.btnFocusSun.addEventListener('click', () => callbacks.onMapCamera('sun'));

  el.btnCloseCase.addEventListener('click', () => callbacks.onCloseCase());
  el.btnToggleDrawer?.addEventListener('click', () => {
    const compact = el.caseDrawer.classList.toggle('is-compact');
    el.btnToggleDrawer.textContent = compact ? '+' : '−';
    el.btnToggleDrawer.setAttribute('aria-expanded', String(!compact));
    callbacks.onUiSfx?.('filter');
  });
  el.btnReplayCase?.addEventListener('click', () => {
    if (currentCase) callbacks.onReplayCaseVoice?.(currentCase.id);
  });
  el.btnInspectFull?.addEventListener('click', () => {
    if (currentCase) callbacks.onInspectFullCase?.(currentCase.id);
  });
  el.btnFlySolar?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    callbacks.onFlySolar?.();
  });
  el.btnFreeLabels?.addEventListener('click', () => {
    freeLabelsVisible = !freeLabelsVisible;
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
  const getStepList = () => (visibleList.some(c => c.id === currentCase?.id) ? visibleList : allStars);
  el.btnPrevCase.addEventListener('click', () => {
    const list = getStepList();
    const cur = list.findIndex(c => c.id === currentCase?.id);
    const next = (cur >= 0 ? cur - 1 + list.length : list.length - 1) % list.length;
    callbacks.onWarpToCase(list[next].id, true);
  });
  el.btnNextCase.addEventListener('click', () => {
    const list = getStepList();
    const cur = list.findIndex(c => c.id === currentCase?.id);
    const next = (cur >= 0 ? cur + 1 : 0) % list.length;
    callbacks.onWarpToCase(list[next].id, true);
  });
  const setPhasePlayLabel = (playing) => {
    if (!el.btnPhasePlay) return;
    const on = !!playing;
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
    el.pngImg.src = `${SITE.assetRoot}fig/${currentCase.id}.png`;
    el.pngNote.textContent = `${currentCase.publicId || currentCase.id} · Original Gaia DR4 diagnostic plot (BJD minus 2455197.5; plot file key ${currentCase.id}).`;
    el.pngDialog.showModal();
  });
  el.btnClosePng.addEventListener('click', () => el.pngDialog.close());
  el.pngDialog.addEventListener('click', ev => { if (ev.target === el.pngDialog) el.pngDialog.close(); });
  el.acWorlds?.addEventListener('click', ev => {
    const orbBtn = ev.target.closest?.('#btnAcOrbit');
    if (orbBtn) {
      callbacks.onUiSfx?.('filter');
      activeAcPaused = !!callbacks.onToggleAlphaCenOrbits?.();
      orbBtn.textContent = activeAcPaused ? 'Orbits: Hold' : 'Orbits: Live';
      orbBtn.setAttribute('aria-pressed', String(activeAcPaused));
      return;
    }
    const stepBtn = ev.target.closest?.('[data-ac-step]');
    if (stepBtn) {
      callbacks.onUiSfx?.('filter');
      const dir = parseInt(stepBtn.dataset.acStep, 10) || 1;
      const curIdx = AC_TOUR_ORDER.indexOf(activeAcMode);
      const next = AC_TOUR_ORDER[((curIdx < 0 ? 0 : curIdx) + dir + AC_TOUR_ORDER.length) % AC_TOUR_ORDER.length];
      setAlphaCenFocus(next);
      callbacks.onSetAlphaCenFocus?.(next);
      return;
    }
    const b = ev.target.closest?.('[data-ac]');
    if (!b) return;
    callbacks.onUiSfx?.('filter');
    setAlphaCenFocus(b.dataset.ac);
    callbacks.onSetAlphaCenFocus?.(b.dataset.ac);
  });
  el.btnExitFree.addEventListener('click', () => {
    if (document.body.classList.contains('has-solar-focus') && callbacks.onClearSolarFocus) {
      callbacks.onUiSfx?.('filter');
      callbacks.onClearSolarFocus();
    } else {
      callbacks.onSetMode('map');
    }
  });

  let dockAutoCollapsedOnce = false;
  let freeIdleTimer = null;
  const freeTutEl = $('freeTutorial');
  let freeTutDismissed = false;
  let freeTutAutoTimer = null;
  let freeTutDoneTimer = null;
  const freeTutDone = new Set();
  const clearFreeTutTimers = () => {
    if (freeTutAutoTimer) { clearTimeout(freeTutAutoTimer); freeTutAutoTimer = null; }
    if (freeTutDoneTimer) { clearTimeout(freeTutDoneTimer); freeTutDoneTimer = null; }
  };
  const hideFreeTutorial = (markDismissed = false) => {
    if (markDismissed) freeTutDismissed = true;
    clearFreeTutTimers();
    if (!freeTutEl || freeTutEl.hidden) return;
    freeTutEl.classList.remove('is-visible');
    freeTutEl.hidden = true;
    resetFreeIdle();
  };
  const armFreeTutAutoHide = (ms = 24000) => {
    if (freeTutAutoTimer) clearTimeout(freeTutAutoTimer);
    freeTutAutoTimer = setTimeout(() => {
      if (freeTutEl && !freeTutEl.hidden && !freeTutEl.matches(':hover')) {
        hideFreeTutorial(true);
      }
    }, ms);
  };
  // 3-step skippable Explore onboarding card
  const EI_KEY = 'gaia_doku_explore_intro_v1';
  const eiEl = $('exploreIntro');
  const eiKicker = $('eiKicker');
  const eiTitle = $('eiTitle');
  const eiBody = $('eiBody');
  const eiDots = $('eiDots');
  const btnEiBack = $('btnEiBack');
  const btnEiNext = $('btnEiNext');
  let eiIdx = 0;
  let eiSeen = false;
  try { eiSeen = localStorage.getItem(EI_KEY) === '1'; } catch {}
  const EI_SLIDES = [
    {
      title: 'The cosmos is yours',
      html: '<p>Fly freely from the edge of the observable universe down to Earth and individual stars.</p>'
    },
    {
      title: 'Controls',
      html: `<div class="ft-grid ft-desktop">
        <div class="ft-step" data-step="move">
          <div class="ft-vis ft-wasd" aria-hidden="true">
            <div class="ft-row"><kbd class="is-pulse">W</kbd></div>
            <div class="ft-row"><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div>
          </div>
          <div class="ft-label"><b>Fly</b><span>WASD or Arrows</span></div>
        </div>
        <div class="ft-step" data-step="look">
          <div class="ft-vis" aria-hidden="true">
            <svg class="ft-ico ft-drag-ico" viewBox="0 0 44 30" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="16" y="5" width="12" height="20" rx="6"/>
              <line x1="22" y1="9" x2="22" y2="13" stroke-linecap="round"/>
              <path class="ft-arr" d="M11 15H4m0 0 3-3m-3 3 3 3M33 15h7m0 0-3-3m3 3-3 3" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="ft-label"><b>Look around</b><span>Click &amp; drag</span></div>
        </div>
        <div class="ft-step" data-step="alt">
          <div class="ft-vis ft-alt" aria-hidden="true">
            <div class="ft-row"><kbd>Space &#8593;</kbd><kbd>Q &#8595;</kbd></div>
            <div class="ft-row"><kbd class="is-wide">Shift · 3&#215;</kbd></div>
          </div>
          <div class="ft-label"><b>Height &amp; boost</b><span>Up, down, faster</span></div>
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
          <div class="ft-label"><b>Speed &amp; stars</b><span>Auto · Click any pin</span></div>
        </div>
      </div>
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
          <div class="ft-label"><b>Fly &amp; inspect</b><span>Pinch to fly · Tap any pin</span></div>
        </div>
      </div>`
    },
    {
      title: 'Inside the map',
      html: '<ul class="ei-list"><li><b>1,915 Gaia stars</b><span>50 narrated</span></li><li><b>97k real galaxies</b><span>Survey Only button</span></li><li><b>Solar System · Alpha Centauri · Top 20 Giants</b><span></span></li></ul><p class="ei-hint"><span class="hint-ptr">P screenshot · H hide UI · F fullscreen · </span><span class="hint-touch">Tap </span>Guide to reopen</p>'
    }
  ];
  const renderExploreIntro = () => {
    const s = EI_SLIDES[eiIdx] || EI_SLIDES[0];
    if (eiKicker) eiKicker.textContent = `Explore · ${eiIdx + 1} / ${EI_SLIDES.length}`;
    if (eiTitle) eiTitle.textContent = s.title;
    if (eiBody) eiBody.innerHTML = s.html;
    if (eiBody && eiIdx === 1) {
      freeTutDone.forEach(step => {
        eiBody.querySelectorAll(`.ft-step[data-step="${step}"]`).forEach(el => el.classList.add('is-done'));
      });
    }
    if (eiDots) Array.from(eiDots.children).forEach((d, i) => d.classList.toggle('is-on', i === eiIdx));
    if (btnEiBack) btnEiBack.hidden = eiIdx === 0;
    if (btnEiNext) btnEiNext.textContent = eiIdx >= EI_SLIDES.length - 1 ? 'Start' : 'Next →';
  };
  const hideExploreIntro = (markSeen = true) => {
    if (markSeen) {
      eiSeen = true;
      try { localStorage.setItem(EI_KEY, '1'); } catch {}
    }
    if (!eiEl || eiEl.hidden) return;
    eiEl.classList.remove('is-visible');
    eiEl.hidden = true;
  };
  const showExploreIntro = ({ force = false } = {}) => {
    if (!eiEl) return;
    if (!force && eiSeen) return;
    hideFreeTutorial(false);
    if (force) freeTutDone.clear();
    eiIdx = 0;
    renderExploreIntro();
    eiEl.hidden = false;
    requestAnimationFrame(() => eiEl.classList.add('is-visible'));
  };
  const isExploreIntroOpen = () => !!(eiEl && !eiEl.hidden);
  $('btnEiClose')?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); hideExploreIntro(true); });
  $('btnEiSkip')?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); hideExploreIntro(true); });
  btnEiBack?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); if (eiIdx > 0) { eiIdx--; renderExploreIntro(); } });
  btnEiNext?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    if (eiIdx < EI_SLIDES.length - 1) { eiIdx++; renderExploreIntro(); }
    else hideExploreIntro(true);
  });

  const showFreeTutorial = ({ force = false } = {}) => {
    // Unified with the 3-step skippable Explore onboarding card so two guides never compete.
    showExploreIntro({ force });
    return;
    if (!force && freeTutDismissed) return;
    if (!document.body.classList.contains('in-free')) return;
    clearFreeTutTimers();
    if (force) {
      freeTutDone.clear();
      freeTutEl.querySelectorAll('.ft-step').forEach(s => s.classList.remove('is-done'));
    }
    freeTutEl.hidden = false;
    document.body.classList.remove('free-idle');
    requestAnimationFrame(() => freeTutEl.classList.add('is-visible'));
    armFreeTutAutoHide(24000);
  };
  const isControlsGuideOpen = () => isExploreIntroOpen() && eiIdx === 1;
  const markFreeTutStep = (step) => {
    if (!step || freeTutDone.has(step)) return;
    if (isControlsGuideOpen()) {
      freeTutDone.add(step);
      eiBody?.querySelectorAll(`.ft-step[data-step="${step}"]`).forEach(s => s.classList.add('is-done'));
      return;
    }
    if (!freeTutEl || freeTutEl.hidden) return;
    freeTutDone.add(step);
    freeTutEl.querySelectorAll(`.ft-step[data-step="${step}"]`).forEach(s => s.classList.add('is-done'));
    const need = window.matchMedia?.('(pointer: coarse)').matches ? 1 : 2;
    if (freeTutDone.size >= need && !freeTutDoneTimer) {
      freeTutDoneTimer = setTimeout(() => hideFreeTutorial(true), 1500);
    }
  };
  $('btnFtClose')?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); hideFreeTutorial(true); });
  $('btnFtOk')?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); hideFreeTutorial(true); });
  $('btnFtMap')?.addEventListener('click', () => { callbacks.onUiSfx?.('filter'); hideFreeTutorial(true); callbacks.onSetMode('map'); });
  $('freeSpeedWrap')?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    callbacks.onResetFreeSpeed?.();
  });
  $('btnFreeGuide')?.addEventListener('click', () => {
    callbacks.onUiSfx?.('filter');
    if (isExploreIntroOpen()) hideExploreIntro(true);
    else showExploreIntro({ force: true });
  });
  freeTutEl?.addEventListener('pointerenter', () => { if (freeTutAutoTimer) { clearTimeout(freeTutAutoTimer); freeTutAutoTimer = null; } });
  freeTutEl?.addEventListener('pointerleave', () => { if (freeTutEl && !freeTutEl.hidden && !freeTutDoneTimer) armFreeTutAutoHide(10000); });
  const isAnyGuideOpen = () => isControlsGuideOpen() || !!(freeTutEl && !freeTutEl.hidden);
  window.addEventListener('keydown', ev => {
    if (!isAnyGuideOpen()) return;
    const k = ev.key.toLowerCase();
    if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) markFreeTutStep('move');
    else if (k === ' ' || k === 'q' || ev.key === 'Shift') markFreeTutStep('alt');
  }, { passive: true });
  let ftDragStart = null;
  const viewCanvas = document.getElementById('view');
  viewCanvas?.addEventListener('pointerdown', ev => {
    if (isAnyGuideOpen()) ftDragStart = [ev.clientX, ev.clientY];
  }, { passive: true });
  window.addEventListener('pointermove', ev => {
    if (!ftDragStart || !isAnyGuideOpen()) return;
    if (Math.hypot(ev.clientX - ftDragStart[0], ev.clientY - ftDragStart[1]) > 14) {
      ftDragStart = null;
      markFreeTutStep('look');
    }
  }, { passive: true });
  window.addEventListener('pointerup', () => { ftDragStart = null; }, { passive: true });
  viewCanvas?.addEventListener('wheel', () => {
    if (isAnyGuideOpen()) markFreeTutStep('speed');
  }, { passive: true });
  viewCanvas?.addEventListener('touchstart', ev => {
    if (isAnyGuideOpen() && ev.touches.length >= 2) markFreeTutStep('move');
  }, { passive: true });

  const resetFreeIdle = () => {
    document.body.classList.remove('free-idle');
    if (freeIdleTimer) clearTimeout(freeIdleTimer);
    if (!document.body.classList.contains('in-free')) return;
    freeIdleTimer = setTimeout(() => {
      if (document.body.classList.contains('in-free') && (freeTutEl?.hidden ?? true) && !el.freeBar?.matches(':hover') && !document.querySelector('.topbar:hover')) {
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
  let lastRailS = '';
  let lastTimelineTime = 0;
  let uiRehearsal = false;
  const RAIL_REHEARSAL_SCALES = ['0.0004', '0.0015', '0.0062', '0.0241', '0.3817'];
  const GATE_PREP_REHEARSAL_WIDTHS = ['8%', '38.4%', '58%', '74.6%', '88%', '100%'];
  const CASE_VEIL_REHEARSAL = [0.96, 0.81, 0.62, 0.43, 0.24, 0.09, 0];
  // Stand-ins for the size badge forms: a giant (radius over 2.2 Suns), a Sun-sized star, a dwarf, a tiny
  // remnant (radius under 0.08 Suns) and a star without a usable distance.
  const SCALE_BADGE_REHEARSAL = [
    { bp_rp: 1.6, raw: { abs_g: -1.5 } }, { bp_rp: 0.8, raw: { abs_g: 3.8 } }, { bp_rp: 1.9, raw: { abs_g: 9.5 } },
    { bp_rp: 0.1, raw: { abs_g: 12.5 } }, { bp_rp: 1.0, raw: { distUncertain: true } }
  ];
  let lastSeekV = '';
  let lastRibbonKey = null;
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
    setProgress(pct, msg) {
      el.loaderFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      el.loaderPct.textContent = `${Math.round(pct)}%`;
      if (msg) el.loaderMsg.textContent = msg;
    },
    hideLoader() {
      document.body.classList.remove('loading');
      // After its 0.3 s fade the hidden loader would keep restyling its title sheen every frame.
      setTimeout(() => { if (!document.body.classList.contains('loading')) el.loader?.classList.add('is-gone'); }, 450);
    },
    setStartPrep(pct, msg) {
      if (!gatePrep) return;
      const v = Math.max(0, Math.min(100, Math.round(pct)));
      if (gatePrepWrap) {
        gatePrepWrap.hidden = false;
        gatePrepWrap.classList.toggle('is-ready', v >= 100);
      }
      if (gatePrepFill) gatePrepFill.style.width = `${v}%`;
      setText(gatePrep, v >= 100 ? 'Ready' : `${msg || 'Preparing scenes...'} ${v}%`);
    },
    // Chrome rasterizes DOM through Skia Graphite on Dawn, which compiles a GPU pipeline the first time a
    // draw type appears and blocks the GPU thread meanwhile: the first solar row switch (ft 35.5 s, 83 ms)
    // and the first Act 6 drawer + light-curve canvas (ft 194 s, 100-166 ms) stalled the film, and so did
    // the clipped four-stop gradient of the progress rail (Story start, ~110 ms), the backdrop blur behind
    // the subtitles (ft 3 s) and the Earth tribute card with its member-state pins, whose blurred text
    // shadow, fractionally placed label layers and fades compiled three more (ft 45-56 s, 30-60 ms each).
    // Show those exact elements once, in their film state and through their real transitions, under a
    // 0.996-opacity loader (fully opaque layers would let the compositor skip rasterizing what lies
    // beneath), then restore the film HUD.
    async rehearseUi(caseObj, frame) {
      if (uiRehearsal || typeof frame !== 'function') return;
      uiRehearsal = true;
      document.body.classList.add('ui-rehearsal');
      const railScale = el.railFill.style.transform;
      // Earth pins: every member state, packed tightly enough that the repulsion pass draws leader lines.
      const cx = window.innerWidth * 0.31 + 0.37, cy = window.innerHeight * 0.42 + 0.61;
      const rehearsalPins = (k) => ESA_MEMBERS.map((m, i) => ({
        code: m.code, name: m.name, hub: !!m.hub, joined: m.joined || null,
        x: cx + (i % 6) * 17.3 + k * 0.29, y: cy + Math.floor(i / 6) * 9.7 + k * 0.17,
        alpha: 0.6 + 0.4 * ((i % 3) / 2)
      }));
      const framesFor = async (ms, each) => {
        const until = performance.now() + ms;
        for (let k = 0; k < 48 && performance.now() < until; k++) { each?.(k); await frame(); }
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
          // The same case in its Explore look (opened from the Star Map): the full case panel draws its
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
        // Start Gate: its first raster (gold title, blurred buttons, prep bar) and the hover re-raster of
        // each control compile their own GPU-process pipelines; the first hover over Story stalled the
        // GPU process for 165 ms, right before the click.
        if (startGate && startGate.hidden) {
          const prepFill = gatePrepFill;
          const prepWidth = prepFill ? prepFill.style.width : '';
          const prepHidden = gatePrepWrap ? gatePrepWrap.hidden : true;
          const prepReady = gatePrepWrap ? gatePrepWrap.classList.contains('is-ready') : false;
          const hoverables = startGate.querySelectorAll('.gate-btn, .gate-cc-btn, .gate-link');
          if (gatePrepWrap) { gatePrepWrap.hidden = false; gatePrepWrap.classList.remove('is-ready'); }
          startGate.hidden = false;
          startGate.classList.add('is-visible');
          try {
            await frame(); await frame();
            for (let k = 0; k < GATE_PREP_REHEARSAL_WIDTHS.length; k++) {
              if (prepFill) prepFill.style.width = GATE_PREP_REHEARSAL_WIDTHS[k];
              for (const b of hoverables) b.classList.toggle('rh-hover', k % 2 === 0);
              await frame(); await frame();
            }
            // The toggles above never let the 0.18 s hover transition finish; the settled hover state is
            // a re-raster of its own (an 80 ms GPU-process stall in the Story click, as the transition ends).
            for (const b of hoverables) b.style.transition = 'none';
            for (const b of hoverables) b.classList.add('rh-hover');
            await frame(); await frame(); await frame();
            for (const b of hoverables) b.classList.remove('rh-hover');
            await frame(); await frame(); await frame();
          } finally {
            for (const b of hoverables) { b.classList.remove('rh-hover'); b.style.transition = ''; }
            if (prepFill) prepFill.style.width = prepWidth;
            if (gatePrepWrap) { gatePrepWrap.hidden = prepHidden; gatePrepWrap.classList.toggle('is-ready', prepReady); }
            startGate.classList.remove('is-visible');
            startGate.hidden = true;
          }
        }
      } catch { /* rehearsal is best effort */ }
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
    showStartGate() {
      if (!startGate) return;
      startGate.hidden = false;
      document.body.classList.add('has-gate');
      requestAnimationFrame(() => startGate.classList.add('is-visible'));
    },
    closeAudioPopover() { setAudioPopover(false); },
    isAudioPopoverOpen() { return !!(audioPopover && !audioPopover.hidden); },
    syncAudioUi,
    toggleDock() { setDockCollapsed(!dockCollapsed); },
    setContextVisibleUi(on) {
      const v = !!on;
      if (el.chkCtx3d) el.chkCtx3d.checked = v;
      el.btnContextToggle?.classList.toggle('is-active', v);
      el.btnContextToggle?.setAttribute('aria-pressed', String(v));
    },
    setFreeDomain,
    setActiveFreeStop,
    setWarpToggleState(on) {
      if (!el.btnWarpToggle) return;
      el.btnWarpToggle.classList.toggle('is-active', !!on);
      el.btnWarpToggle.setAttribute('aria-pressed', String(!!on));
    },
    setWarpLegendVisible(visible) {
      // Called every frame: writing the same hidden value still restyles the legend.
      if (el.warpLegend && el.warpLegend.hidden !== !visible) el.warpLegend.hidden = !visible;
    },
    setDocEdition: applyEditionUi,
    setWarpVeil: setWarpVeilImpl,
    setMode(mode, { inCase = false, fromFilm = false, fromFree = false } = {}) {
      document.body.classList.toggle('in-map', mode === 'map');
      document.body.classList.toggle('in-case', inCase);
      document.body.classList.toggle('from-film', !!(inCase && fromFilm));
      document.body.classList.toggle('in-free', mode === 'free');
      lastModeState = { mode, inCase, fromFilm, fromFree };
      syncModeButtons();
      if (mode === 'map' && !dockAutoCollapsedOnce && window.innerWidth < 900) {
        dockAutoCollapsedOnce = true;
        dockCollapsed = true;
        document.body.classList.add('dock-collapsed');
      }
      el.mapDock.hidden = mode !== 'map' || dockCollapsed;
      if (mode === 'free') resetFreeIdle();
      else {
        document.body.classList.remove('free-idle');
        if (freeIdleTimer) { clearTimeout(freeIdleTimer); freeIdleTimer = null; }
      }
      if (el.btnExpandDock) el.btnExpandDock.hidden = !(mode === 'map' && dockCollapsed);
      if (mode !== 'map' && el.hrPanel) {
        el.hrPanel.hidden = true;
        el.btnHrToggle?.classList.remove('is-active');
        el.btnHrToggle?.setAttribute('aria-pressed', 'false');
      }
      if (mode !== 'map' && el.starHoverTip) el.starHoverTip.hidden = true;
      if (mode !== 'map') hideNebulaCard();
      if (mode !== 'free' && !(mode === 'map' && activeSolarKey && (COSMIC_CARD_SET.has(activeSolarKey) || activeSolarKey.startsWith('GIANT_POS_')))) hideSolarCard();
      if (mode !== 'free') document.body.classList.remove('has-mission-tray');
      if (el.mapGuideToast) el.mapGuideToast.hidden = !(mode === 'map' && !mapToastDismissed && !inCase);
      if (mode !== 'free' || inCase) hideFreeTutorial(false);
      if (mode === 'film') hideExploreIntro(false);
      el.freeBar.hidden = mode !== 'free';
      document.body.classList.toggle('has-mission-tray', !!(mode === 'free' && el.missionTray && !el.missionTray.hidden));
      el.transport.hidden = mode === 'map' || mode === 'free' || (inCase && !fromFilm);
      if (mode !== 'film' && !inCase) {
        infographics.hide();
        document.body.classList.remove('has-ig');
        el.chapterCard.classList.remove('is-visible');
      }
    },
    showFreeTutorial,
    hideFreeTutorial,
    showExploreIntro,
    hideExploreIntro,
    isExploreIntroOpen,
    setFreeMul(mul) {
      el.freeMul.textContent = Math.abs(mul - 1.0) < 0.035 ? 'Auto' : `${mul.toFixed(1)}×`;
    },
    updateTimeline({ time, paused, act, cue, cueProgress = 0, infographic, edition }) {
      if (edition && edition !== currentEdition) applyEditionUi(edition);
      el.btnPlay.classList.toggle('is-paused', paused);
      setText(el.clockNow, formatClock(time));
      lastTimelineTime = time;
      // The fill is a full-width layer the compositor scales: the playhead moves without repainting or
      // re-rasterizing the transport bar every frame (same 0.01 % steps as the old width update).
      const railS = Math.min(1, Math.max(0, time / duration)).toFixed(4);
      if (railS !== lastRailS && !uiRehearsal) { lastRailS = railS; el.railFill.style.transform = `scaleX(${railS})`; }
      // The seek input is transparent: a quarter-second value is plenty for assistive technology, and
      // focus syncs it exactly. Writing it every frame repainted the invisible slider 20 times a second.
      if (document.activeElement !== el.seek) {
        const seekV = (Math.round(time * 4) / 4).toFixed(2);
        if (seekV !== lastSeekV) { lastSeekV = seekV; el.seek.value = seekV; }
      }

      if (act && act.id !== activeActId) {
        activeActId = act.id;
        el.chapterKicker.textContent = act.kicker;
        el.chapterTitle.textContent = act.title;
        el.chapterLead.textContent = (currentEdition === 'story' && act.leadStory) ? act.leadStory : act.lead;
        for (const ch of el.actNav.querySelectorAll('.act-chip')) {
          const on = ch.dataset.act === act.id;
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
        showCaptionSlice(cue.subtitle || cue.text || '', cueProgress);
      } else {
        activeCueId = null;
        showCaptionSlice('', 0);
      }

      if (uiRehearsal) {
        // rehearseUi owns the infographic panel while the loader is up
      } else if (infographic) {
        infographics.update({ ...infographic, time, edition: currentEdition });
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
    updateTelemetry({ speedKmS, distKm, distLabel, starLabel, snap = false }) {
      if (typeof speedKmS === 'number') {
        if (snap || speedKmS < 1e-3 || lastSpeed > speedKmS * 500 + 1e9) lastSpeed = speedKmS;
        else lastSpeed += (speedKmS - lastSpeed) * 0.22;
        setText(el.telSpeed, formatSpeed(lastSpeed));
        // rehearseUi owns the warp glow while the loader is up
        if (!uiRehearsal) el.telSpeed.classList.toggle('is-warp', lastSpeed > KM_PER_SEC_C * 0.5);
      }
      if (distLabel !== undefined) setText(el.telDistLbl, distLabel);
      if (distKm !== undefined) setText(el.telDist, typeof distKm === 'string' ? distKm : formatDistance(distKm));
      if (starLabel !== undefined) setText(el.telStars, starLabel);
    },
    setCaptionsEnabled,
    setCaseSubtitle(text, progress = 0) {
      showCaptionSlice(text || '', progress);
    },
    setPhasePlayLabel,
    setPhaseTrackState,
    closeStartGate,
    setLcZoom,
    showCase,
    hideCase,
    showNebulaCard,
    hideNebulaCard,
    showSolarCard,
    hideSolarCard,
    isSolarCardOpen: () => !!(el.solarCard && !el.solarCard.hidden),
    setSolarOrbitPaused,
    setAlphaCenFocus,
    markMissionVisited,
    setScaleRibbon(info) {
      if (!el.scaleRibbon) return;
      if (!info) {
        if (!el.scaleRibbon.hidden) el.scaleRibbon.hidden = true;
        return;
      }
      const key = `${info.scale}|${info.note || ''}`;
      if (key !== lastRibbonKey) {
        lastRibbonKey = key;
        el.scaleRibbon.innerHTML = `<b>${escHtml(info.scale)}</b><span>${escHtml(info.note || '')}</span>`;
      }
      if (el.scaleRibbon.hidden) el.scaleRibbon.hidden = false;
    },
    updateMwBeacon(info) {
      const b = el.mwBeacon;
      if (!b) return;
      if (!info) { if (!b.hidden) b.hidden = true; return; }
      const d = info.distUnits || 0;
      let distStr = info.distText || '';
      if (!distStr) {
        if (d > 560) distStr = '~46.5+ Gly';
        else if (d > 58) {
          const startGly = (58 * 50000) / 1e9;
          const gly = d <= 60
            ? startGly * Math.pow(0.054 / startGly, (d - 58) / 2)
            : 0.054 * Math.pow(46.5 / 0.054, Math.min(1, (d - 60) / 500));
          distStr = gly >= 1
            ? `~${gly.toFixed(gly >= 10 ? 0 : 1)} Gly`
            : gly >= 0.01 ? `~${Math.round(gly * 1000)} Mly` : `~${(gly * 1000).toFixed(2)} Mly`;
        } else {
          const ly = d * 50000;
          distStr = ly >= 1e6 ? `${(ly / 1e6).toFixed(2)} Mly` : `${Math.round(ly / 1000)} kly`;
        }
      }
      b.style.transform = `translate3d(${info.x.toFixed(1)}px, ${info.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      b.classList.toggle('is-edge', !info.onScreen);
      if (!info.onScreen) {
        const deg = (info.angle * 180 / Math.PI).toFixed(1);
        b.style.setProperty('--mw-ang', `${deg}deg`);
      }
      const key = `${info.onScreen ? '1' : '0'}|${distStr}`;
      if (b.dataset.k !== key) {
        b.dataset.k = key;
        b.innerHTML = info.onScreen
          ? `<i class="mw-dot" aria-hidden="true"></i><span>Milky Way</span><small>${escHtml(distStr)} <span class="mw-ret">↩</span></small>`
          : `<i class="mw-arr" aria-hidden="true"></i><span>Milky Way</span><small>${escHtml(distStr)} <span class="mw-ret">↩</span></small>`;
      }
      if (b.hidden) b.hidden = false;
    },
    flashScreenshot(filename) {
      if (el.shotFlash) {
        el.shotFlash.hidden = false;
        el.shotFlash.classList.remove('is-pop');
        void el.shotFlash.offsetWidth;
        el.shotFlash.classList.add('is-pop');
        clearTimeout(el.shotFlash._t);
        el.shotFlash._t = setTimeout(() => { el.shotFlash.hidden = true; }, 280);
      }
      if (el.shotToast) {
        el.shotToast.textContent = 'Screenshot saved';
        el.shotToast.title = filename || '';
        el.shotToast.hidden = false;
        clearTimeout(el.shotToast._t);
        el.shotToast._t = setTimeout(() => { el.shotToast.hidden = true; }, 2600);
      }
    },
    setModelOverrideState(modelId, opts = {}) {
      activeModelOverride = modelId || null;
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
        el.caseStageLabel.textContent = activeModelOverride
          ? `Illustrative hypothesis · ${MODEL_LABELS[activeModelOverride] || activeModelOverride}`
          : (STAGE_LABELS[currentCase.stageType] || currentCase.stageLabel);
        updateOcculterOverlay(currentCase, isFilm);
        updateCaseStarFilterVisibility(isFilm);
      }
    },
    refreshActiveCaseLc() {
      if (!currentCase || currentCase.isContext) return;
      const real = resolveLc(currentCase);
      if (el.caseMetric && currentCase.headlineMetric) el.caseMetric.textContent = currentCase.headlineMetric;
      if (el.caseMetricUnit && currentCase.headlineUnit) el.caseMetricUnit.textContent = currentCase.headlineUnit;
      renderCaseBadges(currentCase);
      renderDataPane(currentCase, real);
      updateOcculterOverlay(currentCase, document.body.classList.contains('from-film'));
      if (real && real.t_day?.length > 0) {
        if (el.btnLcZoom) el.btnLcZoom.hidden = false;
        updateLcCaption(currentCase, real);
      }
      drawLightCurve(currentCase, lastLcPhase, lastGetFluxAt);
    },
    updateLightCurve(caseObj, phase, getFluxAt) {
      if (!lcScrubbing) el.phaseSlider.value = String(phase);
      drawLightCurve(caseObj, phase, getFluxAt);
    },
    setCaseRateNote(note) {
      const next = note ? String(note) : '';
      if (next === caseRateNote) return;
      caseRateNote = next;
      if (currentCase) updateLcCaption(currentCase, resolveLc(currentCase));
    },
    updatePins,
    updateEarthPins(pins, fade, opts) {
      if (uiRehearsal) return; // rehearseUi owns the Earth pins while the loader is up
      updateEarthPins(pins, fade, opts);
    },
    updateSolarPins,
    updateGiantsRuler,
    setHoverTip(info) {
      if (!el.starHoverTip) return;
      if (!info || !info.item) { el.starHoverTip.hidden = true; return; }
      const it = info.item;
      el.starHoverTip.classList.toggle('is-ctx', !!it.isContext && !it.isHome);
      const tag = it.isHome ? 'OUR STAR · G2V REFERENCE'
        : it.isContext ? 'ESA CONTEXT · NOT IN DATASET'
        : it.shape_group_id ? `${it.headlineMetric} · ${it.shape_group_id} · ${it.distLabel}`
        : `${it.headlineMetric} · ${it.distLabel}`;
      const hint = it.isHome ? 'Click or scroll in to enter Solar System'
        : it.kind === 'galaxy' ? 'Click to frame galaxy'
        : it.kind === 'nebula' ? 'Click to frame nebula'
        : 'Click or scroll in to enter';
      el.starHoverTip.innerHTML = `<b>${escHtml(it.publicId || it.id)}</b> · ${escHtml(tag)}<span>${escHtml(it.shortName || '')}</span><em class="tip-hint">${escHtml(hint)}</em>`;
      const x = Math.min(window.innerWidth - 292, info.x + 14);
      const y = Math.min(window.innerHeight - 62, info.y + 14);
      el.starHoverTip.style.left = `${x}px`;
      el.starHoverTip.style.top = `${y}px`;
      el.starHoverTip.hidden = false;
    },
    getLcWindow(caseObj) {
      const real = resolveLc(caseObj);
      if (real && Array.isArray(real.t_day) && real.t_day.length > 0) return getLcWindow(caseObj, real);
      return [1660, 3675];
    },
    get isLcZoomed() { return lcZoomed; },
    get showAllMissions() { return showAllMissions; },
    get currentCase() { return currentCase; }
  };
}
