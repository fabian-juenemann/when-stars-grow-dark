// Entry point for "When Stars Grow Dark" (Gaia DR4 interactive 3D documentary).

import { SITE, FEATURES } from './config.js';
import { rememberOpeningSound } from './opening-music.js';
import { prepareOpening } from './prologue.js';
import { DocAudio } from './audio.js';
import { bindControlsUi } from './controls-ui.js';
import { createHud } from './hud.js';
import { createEngine } from './engine.js';
import { normalizeWalkableStars, unpackCompactLc, formatZtfOverlay, computeMarkedDepth, computeMarkedPeak, computeColourBadgeFromLc } from './pk1895-data.js';
import { auditShaderHealth, runSceneQC } from '/saltkit/engine/qc-audit.js';

async function loadJson(path, fallback = null) {
  try {
    const r = await fetch(SITE.dataRoot + path);
    if (!r.ok) return fallback;
    return await r.json();
  } catch {
    return fallback;
  }
}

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

  const manifest = await loadJson('manifest.json', { mode: 'public-v1.0.0', hasReleaseCatalog: false, hasLightcurves: true, availableFigs: [] });
  const [narration, methods, walkableJson, showcaseMeta, showcaseLc] = await Promise.all([
    loadJson('narration.json'),
    loadJson('methods.json', { sections: [], credits: [] }),
    loadJson(manifest?.walkableFile || 'walkable_1914_public.json', null),
    loadJson(manifest?.showcaseMetaFile || 'showcase_50_meta.json', null),
    loadJson(manifest?.showcaseLightcurvesFile || 'showcase_lightcurves.json', null)
  ]);

  if (!narration) {
    document.getElementById('loaderMsg').textContent = 'Missing data/narration.json';
    return;
  }

  let cases = [];
  let shortlist = [];
  const lightcurves = {};
  const ztfOverlays = {};
  let fullLcRaw = null;
  let fullLcPromise = null;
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
  for (const s of [...cases, ...shortlist]) allBySid.set(String(s.source_id || s.id), s);

  const ZTF_SIDS = new Set([
    '2202637663822785792', '2036041311249996160', '2055081210519927552', '1961716867821018624',
    '2198108637988867072', '429787589093133824', '406509313014845056', '2209309603449491968'
  ]);
  for (const sid of ZTF_SIDS) {
    const st = allBySid.get(sid);
    if (st) st.hasZtfOverlay = true;
  }

  function hydrateStarLc(sid) {
    const key = String(sid || '');
    if (lightcurves[key]) return lightcurves[key];
    const compact = fullLcRaw?.stars?.[key];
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
          st.headlineMetric = `+${(pk * 100).toFixed(1)}%`;
        }
      } else if (md > 0) {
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

  function ensureFullLightcurves(sidHint = null) {
    if (fullLcRaw) {
      if (sidHint) hydrateStarLc(sidHint);
      return Promise.resolve(true);
    }
    if (!fullLcPromise) {
      fullLcPromise = loadJson(manifest?.fullLightcurvesFile || 'lightcurves_1914.json', null)
        .then(data => {
          if (data && data.stars) {
            fullLcRaw = data;
            if (sidHint) hydrateStarLc(sidHint);
            engine?.refreshActiveCaseLc?.();
            hud?.refreshActiveCaseLc?.();
            return true;
          }
          fullLcPromise = null;
          return false;
        })
        .catch(() => { fullLcPromise = null; return false; });
    }
    return fullLcPromise.then(ok => {
      if (ok && sidHint) {
        hydrateStarLc(sidHint);
        engine?.refreshActiveCaseLc?.();
        hud?.refreshActiveCaseLc?.();
      }
      return ok;
    });
  }

  function ensureZtfLightcurves() {
    if (Object.keys(ztfOverlays).length > 0) return Promise.resolve(ztfOverlays);
    if (!ztfPromise) {
      ztfPromise = loadJson(manifest?.ztfLightcurvesFile || 'ztf_showcase_lc.json', null)
        .then(data => {
          if (data && data.stars) {
            for (const [k, v] of Object.entries(data.stars)) {
              const fmt = formatZtfOverlay(v);
              if (fmt) ztfOverlays[String(k)] = fmt;
            }
            hud?.refreshActiveCaseLc?.();
          }
          return ztfOverlays;
        })
        .catch(() => { ztfPromise = null; return ztfOverlays; });
    }
    return ztfPromise;
  }

  const audio = new DocAudio({ audioRoot: SITE.audioRoot });
  const resumeVoice = document.getElementById('btnResumeVoice');
  audio.onNarrationBlocked = blocked => { resumeVoice.hidden = !blocked; };
  resumeVoice.addEventListener('click', () => audio.retryNarration());
  // The audio graph is built under the loader (prepareAudioEarly below): the synchronous output-device
  // query of `new AudioContext()` (about 60 ms, up to 0.55 s for an idle device) must not land in a
  // running film or in the Start click. The first-gesture hook only retries when that early build failed.
  const prepareAudio = () => { try { audio.prepare(); } catch {} };
  window.addEventListener('pointerdown', prepareAudio, { once: true, capture: true, passive: true });
  window.addEventListener('keydown', prepareAudio, { once: true, capture: true });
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
  let engine = null;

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
    methods,
    manifest,
    lightcurves,
    ztfOverlays,
    getLightcurve: (sid) => hydrateStarLc(sid),
    ensureFullLightcurves,
    ensureZtfLightcurves,
    callbacks: {
      onSeek: (t, playAfter) => engine?.seek(t, playAfter),
      onTogglePlay: () => engine?.togglePlay(),
      onRate: r => { engine?.setRate(r); audio.setFilmRate(r); },
      onSetMode: m => m==='free'&&engine?.mode==='film'?engine.goFreeStop('discover',{offerGuide:true}):engine?.setMode(m),
      onLeaveExplore:()=>engine?.leaveExplore(),
      onResetFreeSpeed: () => engine?.resetFreeSpeed?.(),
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
        const prep = engine?.whenFilmPrepared?.();
        if (prep) await prep;
        await engine?.seek(0, true);
      },
      onStartExplore: async (stop = 'discover', withSound = true) => {
        opening?.leave(withSound);
        if (withSound) {
          await audio.enable(true);
        } else {
          await audio.enable(false);
          hud.setCaptionsEnabled?.(true);
        }
        if (stop === 'map') engine?.setMode?.('map');
        else if (stop === 'solar') await engine?.goFreeStop?.('solar');
        else if (stop === 'alpha_cen') await engine?.warpToCase?.('ALPHA_CEN', true);
        else if (stop === 'giants') await engine?.warpToCase?.('SCALE_GIANTS', true);
        else await engine?.goFreeStop?.(stop, { offerGuide: stop === 'discover' });
      },
      isStartPending: () => !!engine?.filmPrepPending,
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
        if (!audio.enabled) {
          await audio.enable(true);
          hud.syncAudioUi?.(audio.getMix());
        }
        audio.playCueVoice(cc, 0, 'case');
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
      onToggleContext: v => engine?.setContextVisible(v),
      onToggleWarp: () => engine?.toggleWarpOverlay(),
      onMapCamera: w => engine?.setMapCamera(w),
      onWarpToCase: (id, instant) => engine?.warpToCase(id, instant),
      onCloseCase: () => engine?.closeCase(),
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
      onFreeStop: w => engine?.goFreeStop(w),
      onClearSolarFocus: () => engine?.clearSolarFocus?.(),
      onToggleSolarOrbits: () => engine?.toggleSolarOrbits?.(),
      onDaylight: key=>engine?.showDaylight?.(key),
      onSelectModelOverride: modelId => engine?.setCaseModelOverride?.(modelId)
    }
  });

  const canvas = document.getElementById('view');
  engine = await createEngine(canvas, {
    narration, cases, shortlist, manifest, lightcurves,
    getLightcurve: (sid) => hydrateStarLc(sid),
    ensureFullLightcurves,
    ensureZtfLightcurves,
    hud, audio, start, paused: paused || showGate, lean, initialEdition,
    // The audio graph is built under the loader on every start path: when the output device has been
    // idle for a while, `new AudioContext()` waits for it to wake (about 0.55 s measured on Windows),
    // and that wait froze the first frames after the Story or Explore press, or the playing film at the
    // first click on a deep link. The context starts suspended without user activation (Chrome notes
    // that in the console) and enable() resumes it asynchronously. The gesture hook above is the fallback.
    prepareAudioEarly: prepareAudio
  });

  // Keyboard shortcuts
  const toggleHudVisibility = (force) => {
    const hidden = typeof force === 'boolean' ? force : !document.body.classList.contains('hud-hidden');
    if (hidden) hud.hideExploreIntro?.(false);
    document.body.classList.toggle('hud-hidden', hidden);
    const btn = document.getElementById('btnHideHud');
    if (btn) btn.setAttribute('aria-pressed', String(hidden));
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
  // Two physical keys may control the same direction. Keep moving until
  // both are released, even if a dialogue has taken focus in the meantime.
  const flightActions = new Map(Object.entries({
    w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l',
    d: 'r', arrowright: 'r', ' ': 'u', q: 'd', shift: 'boost'
  }));
  const heldFlightKeys = new Map();
  function pressFlightKey(ev) {
    const key = ev.key.toLowerCase();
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
      if (k === 'f' && !ev.repeat && !ev.ctrlKey && !ev.metaKey && !ev.altKey) document.getElementById('btnGateFull')?.click();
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
      if (tag === 'INPUT' || tag === 'TEXTAREA') { ev.target.blur(); return; }
      if (hud.leaveCinema()) return;
      if (hud.dismissHint?.()) return;
      if(engine.stopHere?.())return;
      if (engine.mode === 'case') {
        const acFoc = engine.getStageFocus?.();
        if (acFoc && acFoc !== 'full' && acFoc !== 'ab') { engine.setStageFocus?.('full'); return; }
        engine.closeCase();
      }
      else if (engine.mode === 'free' && engine.hasSolarFocus) engine.clearSolarFocus();
      else if (hud.isSolarCardOpen?.()) hud.hideSolarCard?.();
      else if (engine.mode === 'free') engine.leaveExplore();
      return;
    }
    // A modal <dialog> (Methods, PNG viewer) owns the keyboard: only I may toggle Methods closed, so
    // Space/arrows scroll the dialog instead of seeking or hiding the HUD behind it.
    if (document.querySelector('dialog[open]') && k !== 'i') return;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (k === ' ' && tag === 'BUTTON') return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (engine.mode === 'free') {
      if (k === 't' && !ev.repeat && !ev.shiftKey && !ev.isComposing && !ev.defaultPrevented &&
          !ev.target?.isContentEditable && !ev.target?.closest?.('form,[role="textbox"]') &&
          engine.centreGalaxy?.()) ev.preventDefault();
      pressFlightKey(ev);
    } else if (k === ' ') {
      ev.preventDefault();
      if (engine.mode === 'film') engine.togglePlay();
      else if (engine.mode === 'case') hud.setPhasePlayLabel(engine.togglePhasePlay());
    } else if (k === 'w' || k === 'a' || k === 's' || k === 'd') {
      if (engine.mode === 'map' || engine.mode === 'case') {
        if (engine.mode === 'map') engine.setMode('free');
        pressFlightKey(ev);
      }
    }
    if ((k === 'arrowleft' || k === 'arrowright') && engine.mode === 'film') {
      ev.preventDefault();
      engine.seek(hud.shiftTimeline(engine.time, k === 'arrowleft' ? -5 : 5));
    }
    if (k === 'g' && ['free', 'map', 'case'].includes(engine.mode) && !ev.repeat && !ev.isComposing &&
        !ev.target?.isContentEditable && !document.body.matches('.cinema-view, .hud-hidden')) {
      ev.preventDefault();
      if (hud.isExploreIntroOpen?.()) document.getElementById('btnEiClose')?.click();
      else if (engine.mode === 'free') document.getElementById('btnFreeGuide')?.click();
      else document.getElementById('btnHelpGuide')?.click();
      return;
    }
    if (k === 'e' && !ev.repeat) {
      if(engine.mode==='film')void engine.goFreeStop('discover',{offerGuide:true});
      else if(engine.mode==='free')engine.leaveExplore();
      else engine.setMode('free');
    }
    if (k === 'b' && engine.mode === 'map') hud.toggleDock?.();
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
      if (dlg.open) dlg.close(); else dlg.showModal();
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
      catalogue: walkableJson?.stars, curves: showcaseLc, menu: sound => hud.showStartGate?.(sound) });
    engine.prepareFilm?.();
  }
  if (initialCase) {
    engine.warpToCase(initialCase, true);
  } else if (initialFree) {
    await engine.goFreeStop(initialFree);
  } else if (initialMode === 'map') {
    engine.setMode('map');
  }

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
  const m = document.getElementById('loaderMsg');
  if (m) m.textContent = 'Failed to initialize WebGL2: ' + err.message;
});
