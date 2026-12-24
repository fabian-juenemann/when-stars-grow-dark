// Entry point for "When Stars Grow Dark" (Gaia DR4 interactive 3D documentary).

import { SITE, FEATURES } from './config.js';
import { rememberOpeningSound } from './opening-music.js';
import { prepareOpening } from './prologue.js';
import { DocAudio } from './audio.js';
import { bindControlsUi } from './controls-ui.js';
import { flightKey, keyLetters } from './flight-keys.js';
import { attempt } from './optional-asset.js';
import { createHud } from './hud.js';
import { createEngine } from './engine.js';
import { createFreeFlight } from './free-flight.js';
import { bindSaving, cardName, strongCard } from './calm.js';
import { normalizeWalkableStars, unpackCompactLc, formatZtfOverlay, computeMarkedDepth, computeMarkedPeak, computeColourBadgeFromLc } from './pk1895-data.js';
import { starCue } from './star-voice.js';
import { filmRows } from './star-facts.js';
import { storyOrder } from './star-stories.js';
import { packetFile, packetOf } from './curve-packets.js';
import { auditShaderHealth, runSceneQC } from '/saltkit/engine/qc-audit.js';

// A download without an answer counts as failed, so that the page never waits for ever. The large table gets two
// minutes, about 0.5 Mbit/s.
const BIG = 120000;
async function loadJson(path, fallback = null, ms = 30000) {
  try {
    return await attempt(async signal => {
      const r = await fetch(SITE.dataRoot + path, { signal });
      return r.ok ? r.json() : fallback;
    }, { ms });
  } catch {
    return fallback;
  }
}

// Resolves once the page has been drawn, so that heavy work never delays the first picture. A tab that
// opens in the background draws nothing and goes on after a moment.
const drawn = () => Promise.race([
  new Promise(done => requestAnimationFrame(() => setTimeout(done))),
  new Promise(done => setTimeout(done, 250))
]);

async function boot() {
  const params = new URLSearchParams(location.search);
  const start = parseFloat(params.get('t') || '0') || 0;
  const paused = params.get('paused') === '1';
  const lean = params.get('lean') === '1';
  const initialCase = params.get('case');
  const initialMode = params.get('mode');
  const initialFree = params.get('free');
  const showGate = !paused && !lean && !params.has('t') && !initialCase && !initialMode && !initialFree;
  const setupOpening = prepareOpening(params, showGate);
  const rawCut = (params.get('cut') || params.get('edition') || '').toLowerCase();
  const initialEdition = rawCut === 'deep' && FEATURES.deepDive ? 'deep' : 'story';

  const loaderDrawn = drawn();
  const manifest = await loadJson('manifest.json', { mode: 'public-v1.0.0', hasReleaseCatalog: false, hasLightcurves: true, availableFigs: [] });
  const downloads = Promise.all([
    loadJson('narration.json'),
    loadJson('methods.json', { sections: [], credits: [] }),
    loadJson(manifest?.walkableFile || 'walkable_1914_public.json', null, BIG),
    loadJson(manifest?.showcaseMetaFile || 'showcase_50_meta.json', null),
    loadJson(manifest?.showcaseLightcurvesFile || 'showcase_lightcurves.json', null),
    loadJson('star-voices.json', { stars: {} }),
    loadJson('flight-voices.json', {})
  ]);

  // Build the audio graph under the loader, while the data arrives: the synchronous output-device query of
  // `new AudioContext()` (about 60 ms, up to 0.55 s when the device has been idle for a while) must not land
  // in the opening, a running film or the Start click. The context starts suspended without user activation
  // (Chrome notes that in the console) and enable() resumes it. The first gesture only retries when this failed.
  const audio = new DocAudio({ audioRoot: SITE.audioRoot });
  const prepareAudio = () => { try { audio.prepare(); } catch {} };
  await loaderDrawn;
  prepareAudio();
  window.addEventListener('pointerdown', prepareAudio, { once: true, capture: true, passive: true });
  window.addEventListener('keydown', prepareAudio, { once: true, capture: true });

  const [narration, methods, walkableJson, showcaseMeta, showcaseLc, voices, flightVoices] = await downloads;

  if (!narration) {
    document.getElementById('loaderMsg').textContent = 'Missing data/narration.json';
    return;
  }

  let cases = [];
  let shortlist = [];
  const lightcurves = {};
  const ztfOverlays = {};
  const curveLoads = new Map();
  let curveAsked = '', curveFailed = false;
  let listenTurn = 0;
  let ztfPromise = null;

  if (showcaseLc && typeof showcaseLc === 'object') {
    for (const [k, v] of Object.entries(showcaseLc)) {
      if (k !== '_meta' && v && Array.isArray(v.t_day)) lightcurves[String(k)] = v;
    }
  }

  if (walkableJson && Array.isArray(walkableJson.stars)) {
    const norm = normalizeWalkableStars(walkableJson, showcaseMeta, lightcurves);
    cases = norm.showcase50;
    shortlist = norm.walkableRest;
  } else {
    cases = await loadJson(manifest?.casesFile || 'cases.json', []);
    shortlist = manifest?.shortlistFile ? await loadJson(manifest.shortlistFile, []) : [];
    if (manifest?.hasLightcurves && !Object.keys(lightcurves).length) {
      const leg = await loadJson('lightcurves.json', null);
      if (leg) Object.assign(lightcurves, leg);
    }
  }

  const allBySid = new Map();
  for (const s of [...cases, ...shortlist]) {
    allBySid.set(String(s.source_id || s.id), s);
    // The first recordings were written before the reports. A star with a report has a recording of its own or none.
    if (s.plain_en && narration.caseCues) delete narration.caseCues[s.id];
    if (voices.stars[s.id]) (narration.caseCues ??= {})[s.id] = starCue(s.id, voices.stars[s.id]);
  }
  // The walk through the stars that tell their story. Their names in the sky follow the same order.
  const film = filmRows(narration, [...allBySid.values()]).map(star => String(star.source_id));
  const stories = storyOrder([...allBySid.values()], star => !!voices.stars[star.id], film);
  stories.forEach((star, i) => { star.story = i; star.fromFilm = film.includes(String(star.source_id)); });

  const ZTF_SIDS = new Set([
    '2202637663822785792', '2036041311249996160', '2055081210519927552', '1961716867821018624',
    '2198108637988867072', '429787589093133824', '406509313014845056', '2209309603449491968'
  ]);
  for (const sid of ZTF_SIDS) {
    const st = allBySid.get(sid);
    if (st && !st.plain_en) st.hasZtfOverlay = true;
  }

  function hydrateStarLc(sid, compact = null) {
    const key = String(sid || '');
    if (lightcurves[key]) return lightcurves[key];
    if (!compact) return null;
    const unpacked = unpackCompactLc(compact);
    if (!unpacked) return null;
    lightcurves[key] = unpacked;
    const st = allBySid.get(key);
    if (st) {
      const isBright = st.stageType === 'brightening' || st.event_sign === 'brightening';
      const md = computeMarkedDepth(unpacked);
      if (md > 0) st.markedDepth = md;
      if (isBright) {
        const pk = computeMarkedPeak(unpacked);
        if (pk > 0) {
          st.markedPeak = pk;
          if (!st.plain_en) st.headlineMetric = `+${(pk * 100).toFixed(1)}%`;
        }
      } else if (md > 0 && !st.plain_en) {
        st.headlineMetric = `${(md * 100).toFixed(1)}%`;
      }
      if (!st.colour_badge) st.colour_badge = computeColourBadgeFromLc(unpacked, st.event_sign);
      if (st.eventCenterDay == null && unpacked.t_day.length) {
        let bestI = -1;
        for (let i = 0; i < unpacked.t_day.length; i++) {
          if (unpacked.marked[i] && Number.isFinite(unpacked.flux_g[i])) {
            if (bestI < 0 || (st.event_sign === 'brightening' ? unpacked.flux_g[i] > unpacked.flux_g[bestI] : unpacked.flux_g[i] < unpacked.flux_g[bestI])) bestI = i;
          }
        }
        if (bestI >= 0) st.eventCenterDay = unpacked.t_day[bestI];
      }
    }
    return unpacked;
  }

  // Asks for the measurements of one star. Its packet brings a few others, which are then there as well.
  function ensureLightcurve(sid) {
    const key = String(sid ?? ''), n = packetOf(key);
    // The card says why its chart is empty, and a new visit asks again.
    const report = failed => {
      if (curveFailed === failed) return;
      curveFailed = failed;
      hud?.refreshActiveCaseLc?.();
    };
    curveAsked = key;
    report(false);
    if (n < 0 || lightcurves[key]) return Promise.resolve(true);
    if (!curveLoads.has(n)) curveLoads.set(n, loadJson(packetFile(n)).then(data => {
      if (!data?.stars) curveLoads.delete(n);
      return data?.stars ?? null;
    }));
    return curveLoads.get(n).then(stars => {
      if (stars) hydrateStarLc(key, stars[key]);
      // An answer for a star that was left meanwhile says nothing about the open one.
      if (curveAsked === key) {
        report(!stars);
        engine?.refreshActiveCaseLc?.();
        hud?.refreshActiveCaseLc?.();
      }
      return !!stars;
    });
  }

  function ensureZtfLightcurves() {
    if (Object.keys(ztfOverlays).length > 0) return Promise.resolve(ztfOverlays);
    if (!manifest?.ztfLightcurvesFile) return Promise.resolve(ztfOverlays); // the stars of release 2.0 come without them
    if (!ztfPromise) {
      ztfPromise = loadJson(manifest.ztfLightcurvesFile, null)
        .then(data => {
          if (data && data.stars) {
            for (const [k, v] of Object.entries(data.stars)) {
              const fmt = formatZtfOverlay(v);
              if (fmt) ztfOverlays[String(k)] = fmt;
            }
            hud?.refreshActiveCaseLc?.();
          } else ztfPromise = null;
          return ztfOverlays;
        })
        .catch(() => { ztfPromise = null; return ztfOverlays; });
    }
    return ztfPromise;
  }

  const resumeVoice = document.getElementById('btnResumeVoice');
  audio.onNarrationBlocked = blocked => { resumeVoice.hidden = !blocked; };
  resumeVoice.addEventListener('click', () => audio.retryNarration());
  const MIX_KEY = 'gaia_doku_audio_mix_v1';
  try {
    const saved = JSON.parse(localStorage.getItem(MIX_KEY) || 'null');
    if (saved && typeof saved === 'object') audio.setMix(saved);
  } catch {}
  const saveMix = () => {
    try {
      const m = audio.getMix();
      localStorage.setItem(MIX_KEY, JSON.stringify({
        voice: m.voice, music: m.music, sfx: m.sfx,
        voiceEnabled: m.voiceEnabled, musicEnabled: m.musicEnabled, sfxEnabled: m.sfxEnabled
      }));
    } catch {}
  };
  // The start screen does not wait for the engine. Whatever a visitor chooses there does.
  let engine = null, engineReady = null;
  // ?intro=0 leaves out everything that comes by itself.
  const quiet = params.get('intro') === '0';
  /** Into the free flight: out of the film to the whole Milky Way, from a star to where one was. The first flight offers itself. */
  function enterExplore() {
    if (engine?.mode === 'film') return engine.goFreeStop('discover', { offerGuide: 'film' });
    if (!quiet) hud.enableExploreTips?.('start');
    return engine?.setMode('free');
  }

  async function setSound(flag) {
    const on = await audio.enable(!!flag);
    if (!flag || on) {
      try { rememberOpeningSound(window.localStorage, on); } catch {}
    }
    return on;
  }
  let opening;
  const hud = createHud({
    startGated: showGate,
    narration,
    cases,
    shortlist,
    stories,
    methods,
    manifest,
    lightcurves,
    ztfOverlays,
    getLightcurve: (sid) => hydrateStarLc(sid),
    ensureZtfLightcurves,
    curvesFailed: () => curveFailed,
    callbacks: {
      onSeek: (t, playAfter) => engine?.seek(t, playAfter),
      onTogglePlay: () => engine?.togglePlay(),
      onRate: r => { engine?.setRate(r); audio.setFilmRate(r); },
      onSetMode: m => m === 'free' ? enterExplore() : engine?.setMode(m),
      onLeaveExplore:()=>engine?.leaveExplore(),
      onResetFreeSpeed: () => engine?.resetFreeSpeed?.(),
      /** A star tells its story, or is about to. */
      starTells: () => audio.isVoiceSpeaking('case') || audio.voicePending('case'),
      /** The spoken line of a step of the first flight. */
      flightTells: () => audio.isVoiceSpeaking('guide') || audio.voicePending('guide'),
      onFlightVoice: step => {
        if (step) { if (flightVoices[step]) engine?.tellFlight({ id: 'flight_' + step, audio: `flight_${step}.mp3`, lufs: flightVoices[step].lufs }); }
        else if (audio.voiceKind === 'guide') audio.stopVoice();
      },
      onPracticeRelease: cancel => {
        releaseFlightKeys();
        engine?.releasePractice(cancel);
      },
      onSetEdition: ed => engine?.setDocEdition?.(ed),
      onPlayDeepDive: () => {
        if (!FEATURES.deepDive) return;
        engine?.setDocEdition?.('deep');
        void engine?.seek(70.05, true);
      },
      onGateSound: on => opening?.setSound(on),
      onGateClosed: () => opening?.releaseBackdrop(),
      onStartFailed: async () => {
        await audio.enable(false);
      },
      onStartExperience: async (withSound) => {
        opening?.leave(withSound);
        if (withSound) {
          await audio.enable(true);
        } else {
          await audio.enable(false);
          hud.setCaptionsEnabled?.(true);
        }
        await engineReady;
        const prep = engine?.whenFilmPrepared?.();
        if (prep) await prep;
        await engine?.seek(0, true);
      },
      isEnginePending: () => !engine,
      // Resume the audio in the original click: Safari no longer allows it after the wait.
      onWaitForEngine: async withSound => {
        opening?.leave(withSound);
        await audio.enable(!!withSound);
        await engineReady;
      },
      onStartExplore: async (stop = 'discover', withSound = true) => {
        opening?.leave(withSound);
        if (withSound) {
          await audio.enable(true);
        } else {
          await audio.enable(false);
          hud.setCaptionsEnabled?.(true);
        }
        if (stop === 'solar') await engine?.goFreeStop?.('solar');
        else if (stop === 'alpha_cen') await engine?.warpToCase?.('ALPHA_CEN', true);
        else if (stop === 'giants') await engine?.warpToCase?.('SCALE_GIANTS', true);
        else await engine?.goFreeStop?.(stop, { offerGuide: stop === 'discover' && (quiet || 'start') });
      },
      isStartPending: () => !engine || !!engine.filmPrepPending,
      // Audio may resume wherever the audience paused or scrubbed.
      onSetSound: setSound,
      onSetAudioMix: (patch) => {
        audio.setMix(patch);
        saveMix();
        return audio.getMix();
      },
      onGetAudioMix: () => audio.getMix(),
      onUiSfx: (name) => audio.playSfx(name),
      onReplayCaseVoice: async (id) => {
        const cc = narration.caseCues?.[id];
        if (!cc) return;
        const turn = ++listenTurn;
        // Whoever asks for the voice wants to hear it, even if it was switched off by itself.
        if (!audio.voiceEnabled) { audio.setMix({ voiceEnabled: true }); saveMix(); }
        if (!audio.enabled) await audio.enable(true);
        hud.syncAudioUi?.(audio.getMix());
        if (turn === listenTurn) engine?.tellCase(id);
      },
      onInspectFullCase: (id) => engine?.inspectFullCase?.(id),
      onFilmScene: async start=>{
        if(!engine||!Number.isFinite(start))return;
        engine.setDocEdition('story');
        await engine.seek(start,true);
      },
      onGalaxyObservation:(field,canvas,signal)=>engine.renderObservation(field,canvas,signal),
      onSkyDirection:row=>engine?.goFreeStop('sky_direction',{direction:row}),
      onMapFilter: f => engine?.setMapFilter(f),
      getStarView: () => engine?.getStarView(),
      onRings: on => engine?.setRings(on),
      onDiscWarp: on => engine?.setDiscWarp(on),
      onWarpToCase: (id, instant) => engine?.warpToCase(id, instant),
      onCloseCase: () => engine?.closeCase(),
      onHushCase: () => engine?.hushCase(),
      onBareCase: on => engine?.bareCase(on),
      onScrubPhase: u => engine?.scrubPhase(u),
      onListenCursor: u=>engine?.scrubPhase(u,{showGuide:false}),
      onSonificationOutput: ()=>audio.getSonificationOutput(),
      onCompareVisit: (u,a,b)=>engine?.comparisonAt(u,a,b),
      onScrubState: active => engine?.setScrubbing(active),
      onToggleLcZoom: (oldWin, newWin) => engine?.preserveLcDay(oldWin, newWin),
      onTogglePhasePlay: () => engine?.togglePhasePlay(),
      onTogglePhaseTrack: () => engine?.togglePhaseTrack(),
      onFlySolar: () => engine?.goFreeStop('sun'),
      onVisitAlphaCen: () => engine?.warpToCase('ALPHA_CEN'),
      onSetAlphaCenFocus: m => engine?.setStageFocus?.(m),
      onToggleAlphaCenOrbits: () => engine?.toggleStageOrbits?.() ?? false,
      isMotionReduced: () => !!engine?.reducedMotion,
      onCentreView: view => engine?.setStageFocus?.(view),
      onCentreYear: year => engine?.setStageYear?.(year),
      onCentreLayout: () => engine?.wakeView?.(),
      onRoom: () => engine?.redraw?.(),
      onFreeStop: w => engine?.goFreeStop(w),
      onAnswerVisit: w => engine?.answerVisit(w),
      onClearSolarFocus: () => engine?.clearSolarFocus?.(),
      onToggleSolarOrbits: () => engine?.toggleSolarOrbits?.(),
      onVenusView: id => engine?.setVenusView?.(id),
      onJupiterView: id => engine?.setJupiterView?.(id),
      missingPart: key => engine?.missingPart?.(key) ?? '',
      pictureState: key => engine?.pictureState?.(key),
      clearSky: key => !!engine?.clearSky?.(key),
      measured: key => !!engine?.measured?.(key),
      onDaylight: key=>engine?.showDaylight?.(key),
      onSelectModelOverride: modelId => engine?.setCaseModelOverride?.(modelId)
    }
  });

  const canvas = document.getElementById('view');
  async function startEngine() {
    // The opening has a sky of its own. Show it now and build the 3D scenes behind it.
    if (showGate) await drawn();
    engine = await createEngine(canvas, {
      narration, cases, shortlist, manifest, lightcurves,
      getLightcurve: (sid) => hydrateStarLc(sid),
      ensureLightcurve,
      ensureZtfLightcurves,
      hud, audio, start, paused: paused || showGate, lean, initialEdition,
      calm: () => opening?.calm(), prepare: showGate
    });
    if (showGate && !engine.prepareFilm?.()) hud.setStartPrep?.(100);
  }

  // Keyboard shortcuts
  let beforePhoto = null;
  const toggleHudVisibility = (force) => {
    const hidden = typeof force === 'boolean' ? force : !document.body.classList.contains('hud-hidden');
    const focused = document.activeElement, seen = node => !!node && node !== document.body && node.checkVisibility?.({ visibilityProperty: true });
    if (hidden) hud.hideExploreIntro?.(false);
    document.body.classList.toggle('hud-hidden', hidden);
    const btn = document.getElementById('btnHideHud');
    if (btn) btn.setAttribute('aria-pressed', String(hidden));
    // The keyboard must not stay on a button that has left the picture. After the photo mode it returns to where it was.
    if (hidden) beforePhoto = focused;
    // In between it rests on the picture itself.
    const picture = document.getElementById('view');
    if (hidden ? focused === document.body || focused?.closest?.('#qPhoto') : seen(focused) && focused !== picture) return;
    [...hidden ? [] : [beforePhoto, document.getElementById('qShoot'), btn], picture].find(seen)?.focus({ preventScroll: true });
  };
  document.getElementById('btnHideHud')?.addEventListener('click', () => toggleHudVisibility());
  document.getElementById('btnShowHud')?.addEventListener('click', () => toggleHudVisibility(false));
  document.getElementById('btnScreenshot')?.addEventListener('click', () => { void engine.captureScreenshot(); });
  document.getElementById('mwBeacon')?.addEventListener('click', () => { void engine.goFreeStop('galaxy'); });
  const btnFreeSurvey = document.getElementById('btnFreeSurvey');
  btnFreeSurvey?.addEventListener('click', () => {
    const on = engine.setRealGalaxiesVisible(!engine.realGalaxiesVisible);
    // If toggled while sitting inside the Milky Way, gently step back to the Cosmic Web so the user immediately sees the real galaxies
    if (on && engine.mode === 'free' && engine.freeDomain === 'cosmic' && (engine.freePos.length() < 18 || engine.freePos.length()>535)) {
      void engine.goFreeStop('web');
    }
  });

  // Direct explore jumps are now driven by #btnStartExplore + .gate-stop in hud.js.

  // Compact Controls & Glossary popover
  const btnHelp = document.getElementById('btnHelp');
  const helpPop = document.getElementById('helpPopover');
  const setHelpOpen = (flag) => {
    if (!helpPop || !btnHelp) return;
    const open = typeof flag === 'boolean' ? flag : helpPop.hidden;
    helpPop.hidden = !open;
    btnHelp.classList.toggle('is-on', open);
    btnHelp.setAttribute('aria-pressed', String(open));
    btnHelp.setAttribute('aria-expanded', String(open));
    if (open) hud.closeAudioPopover?.();
  };
  btnHelp?.addEventListener('click', (ev) => { ev.stopPropagation(); setHelpOpen(); });
  document.addEventListener('click', (ev) => {
    if (helpPop && !helpPop.hidden && !helpPop.contains(ev.target) && ev.target !== btnHelp) setHelpOpen(false);
  });

  bindControlsUi();
  // The page names the keys as they are printed on the keyboard of the visitor.
  const printed = keyLetters(), labelKeys = () => printed.label();
  labelKeys();
  printed.onChange(labelKeys);
  // Two physical keys may control the same direction. Keep moving until
  // both are released, even if a dialogue has taken focus in the meantime.
  const flightActions = new Map(Object.entries({
    w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l',
    d: 'r', arrowright: 'r', ' ': 'u', q: 'd', shift: 'boost'
  }));
  const heldFlightKeys = new Map();
  function pressFlightKey(ev) {
    const key = flightKey(ev);
    const action = flightActions.get(key);
    if (!action) return;
    if (key === ' ' || key.startsWith('arrow')) ev.preventDefault();
    heldFlightKeys.set(ev.code || key, action);
    engine.keys[action] = 1;
  }
  function releaseFlightKeys() {
    for (const action of heldFlightKeys.values()) engine.keys[action] = 0;
    heldFlightKeys.clear();
  }
  window.addEventListener('blur', releaseFlightKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseFlightKeys();
  });
  window.addEventListener('keydown', ev => {
    if (document.body.matches('.loading, .opening-active')) return;
    const tag = ev.target?.tagName;
    const k = ev.key.toLowerCase();
    if (document.body.classList.contains('has-gate')) {
      if (document.getElementById('startGate')?.getAttribute('aria-busy') === 'true') return;
      if (k === 'm' && !ev.repeat && !ev.ctrlKey && !ev.metaKey && !ev.altKey) document.getElementById('btnGateSound')?.click();
      if (k === 'escape') hud.leaveCinema();
      if (k === 'f' && !ev.repeat && !ev.ctrlKey && !ev.metaKey && !ev.altKey) void hud.display.toggle();
      return;
    }
    if (k === 'escape') {
      if (hud.dismissMarker?.()) return;
      if (hud.isExploreIntroOpen?.()) { hud.hideExploreIntro?.(true); return; }
      if (document.querySelector('dialog[open]')) return;
      if (helpPop && !helpPop.hidden) { setHelpOpen(false); return; }
      if (hud.isAudioPopoverOpen?.()) {
        hud.closeAudioPopover?.();
        if (tag === 'INPUT' || tag === 'TEXTAREA') ev.target.blur();
        return;
      }
      // A hidden interface comes back first. Nothing beneath it closes unseen.
      if (document.body.classList.contains('hud-hidden')) { toggleHudVisibility(false); return; }
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        ev.target.blur();
        if (tag !== 'INPUT' || !['radio', 'checkbox'].includes(ev.target.type)) return;
      }
      if (hud.leaveCinema()) return;
      if (hud.dismissHint?.()) return;
      // The view info panel lies below popovers and dialogs, and above flights and the view itself.
      if (engine.proof?.line?.release()) return;
      if(engine.answerVisit?.()||engine.stopHere?.())return;
      if (engine.mode === 'case') {
        // One step back from a body to the whole view. The size comparison has none, so there it closes.
        const acFoc = engine.getStageFocus?.();
        if (acFoc && !['full', 'ab', 'close'].includes(acFoc) && engine.setStageFocus?.('full')) return;
        engine.closeCase();
      }
      else if (hud.isNebulaCardOpen?.()) hud.hideNebulaCard();
      else if (engine.mode === 'free' && engine.hasSolarFocus) engine.clearSolarFocus();
      else if (hud.isSolarCardOpen?.()) hud.hideSolarCard?.();
      else if (engine.mode === 'free') engine.leaveExplore();
      return;
    }
    // A modal <dialog> (Methods, PNG viewer) owns the keyboard: only I may toggle Methods closed, so
    // Space/arrows scroll the dialog instead of seeking or hiding the HUD behind it.
    if (document.querySelector('dialog[open]') && k !== 'i') return;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    // Space belongs to a focused button and to a heading that opens.
    if (k === ' ' && (tag === 'BUTTON' || tag === 'SUMMARY')) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (engine.mode === 'free') {
      if (k === 't' && !ev.repeat && !ev.shiftKey && !ev.isComposing && !ev.defaultPrevented &&
          !ev.target?.isContentEditable && !ev.target?.closest?.('form,[role="textbox"]') &&
          engine.centreGalaxy?.()) ev.preventDefault();
      pressFlightKey(ev);
      // On some keyboards a flight key carries the letter of a shortcut. Here it only flies.
      if (/^[wasdq]$/.test(flightKey(ev))) return;
    } else if (k === ' ') {
      ev.preventDefault();
      if (ev.repeat) return;
      if (engine.mode === 'film') engine.togglePlay();
      else if (engine.mode === 'case' && !engine.toggleStageClock()) hud.setPhasePlayLabel(engine.togglePhasePlay());
    } else if (/^[wasd]$/.test(flightKey(ev))) {
      if (engine.mode === 'case') {
        pressFlightKey(ev);
        return;
      }
    }
    if ((k === 'arrowleft' || k === 'arrowright') && engine.mode === 'film') {
      ev.preventDefault();
      engine.seek(hud.shiftTimeline(engine.time, k === 'arrowleft' ? -5 : 5));
    }
    if (k === 'g' && ['free', 'case'].includes(engine.mode) && !ev.repeat && !ev.isComposing &&
        !ev.target?.isContentEditable && !document.body.matches('.cinema-view, .hud-hidden')) {
      ev.preventDefault();
      if (hud.isExploreIntroOpen?.()) document.getElementById('btnEiClose')?.click();
      else if (engine.mode === 'free') document.getElementById('btnFreeGuide')?.click();
      else document.getElementById('btnHelpGuide')?.click();
      return;
    }
    if (k === 'e' && !ev.repeat) {
      if (engine.mode === 'free') engine.leaveExplore();
      else void enterExplore();
    }
    if (k === 'b' && !ev.repeat && engine.mode === 'free' && !hud.flightPractice) hud.toggleStars?.();
    if (k === 'h') toggleHudVisibility();
    if (k === 'p') { void engine.captureScreenshot(); }
    if (ev.key === '?') setHelpOpen();
    if (k === 'c') document.getElementById('btnCc').click();
    if (k === 'm') {
      void (async () => {
        const on = await setSound(!audio.enabled);
        hud.syncAudioUi?.({ ...audio.getMix(), enabled: !!on });
      })();
    }
    if (k === 'i') {
      const dlg = document.getElementById('methodsDialog');
      if (dlg.open) { dlg.close(); return; }
      if (document.querySelector('dialog[open]')) return;
      if (!ev.repeat && engine.proof?.line?.toggle?.(true)) return;
      // In Explore the key belongs to the panel at the edge alone. Methods keeps its button at the top.
      // Elsewhere no page of text may cover a bare picture.
      if (engine.mode === 'free' || document.body.matches('.hud-hidden, .cinema-view')) return;
      if (!ev.repeat) dlg.showModal();
    }
    if (k === 'f' && !ev.repeat) {
      hud.hideExploreIntro?.(false);
      document.getElementById('btnFull').click();
    }
    if (k >= '1' && k <= '7' && !ev.ctrlKey && !ev.metaKey) {
      const act = narration.acts[parseInt(k, 10) - 1];
      if (act) engine.seek(act.start);
    }
  });
  window.addEventListener('keyup', ev => {
    const key = ev.code || ev.key.toLowerCase();
    const action = heldFlightKeys.get(key);
    if (!action) return;
    heldFlightKeys.delete(key);
    for (const other of heldFlightKeys.values()) if (other === action) return;
    engine.keys[action] = 0;
  }, true);

  hud.syncAudioUi?.(audio.getMix());
  if (showGate) {
    opening = setupOpening({ audio, url: SITE.audioRoot + 'opening-light.mp3',
      catalogue: walkableJson?.stars, menu: sound => hud.showStartGate?.(sound), display: hud.display });
    hud.setProgress(4, 'Preparing scenes...');
    hud.hideLoader();
  }
  engineReady = startEngine();
  try {
    await engineReady;
  } catch (err) {
    opening?.releaseBackdrop();
    opening?.leave(false);
    throw err;
  }
  if (initialCase) {
    engine.warpToCase(initialCase, true);
  } else if (initialFree) {
    await engine.goFreeStop(initialFree);
  } else if (initialMode === 'map') {
    // Links from the time when the stars had a map of their own.
    await engine.goFreeStop('discover');
    hud.openStars();
  }

  let storage = null;
  try { storage = window.localStorage; } catch {}
  bindSaving(document.getElementById('btnEnergy'), on => engine.setSaving(on), storage, !strongCard(cardName(engine.stage.renderer.getContext())));
  createFreeFlight({ engine, hud });

  // Verification / diagnostic hook (non-intrusive)
  window.__GAIA_DOKU__ = {
    engine,
    hud,
    audio,
    cases,
    shortlist,
    narration,
    auditShaders: () => auditShaderHealth(engine.renderer),
    qc: () => runSceneQC({
      scene: engine.activeScene,
      camera: engine.camera,
      renderer: engine.renderer,
      hasLoader: true,
      world: { season: 'none', weather: 'clear', timeOfDay: 'night', isSpace: true }
    })
  };
}

boot().catch(err => {
  console.error('Boot failed:', err);
  // The start screen may already be up. Its choices would lead nowhere, so the loader returns with the reason.
  for (const id of ['prologue', 'startGate']) document.getElementById(id)?.setAttribute('hidden', '');
  const loader = document.getElementById('loader');
  loader?.classList.remove('is-gone');
  loader?.removeAttribute('aria-hidden');
  document.body.classList.remove('opening-active', 'opening-pending', 'has-gate');
  document.body.classList.add('loading');
  const m = document.getElementById('loaderMsg');
  if (m) m.textContent = 'Failed to initialize WebGL2: ' + err.message;
});
