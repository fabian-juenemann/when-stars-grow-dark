// Entry point for "When Stars Grow Dark" (Gaia DR4 interactive 3D documentary).

import { SITE, FEATURES } from './config.js';
import { DocAudio } from './audio.js';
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
  const showGate = !paused && !lean && !params.has('t') && !initialCase && !initialMode && !initialFree;
  let engine = null;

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
      onSetMode: m => engine?.setMode(m),
      onResetFreeSpeed: () => engine?.resetFreeSpeed?.(),
      onSetEdition: ed => engine?.setDocEdition?.(ed),
      onPlayDeepDive: () => {
        if (!FEATURES.deepDive) return;
        engine?.setDocEdition?.('deep');
        void engine?.seek(70.05, true);
      },
      onStartExperience: async (withSound) => {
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
      onStartExplore: async (stop = 'observable', withSound = true) => {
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
        else await engine?.goFreeStop?.('observable');
        hud.showExploreIntro?.();
      },
      isStartPending: () => !!engine?.filmPrepPending,
      onSetSound: async (flag) => {
        const wasOff = !audio.enabled;
        const on = await audio.enable(!!flag);
        if (on && wasOff && engine && engine.mode === 'film' && engine.time > 0.9 && engine.time < 4.0) {
          await engine.seek(0.6, !engine.paused);
        }
        return on;
      },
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
      onMapFilter: f => engine?.setMapFilter(f),
      onToggleContext: v => engine?.setContextVisible(v),
      onToggleWarp: () => engine?.toggleWarpOverlay(),
      onMapCamera: w => engine?.setMapCamera(w),
      onWarpToCase: (id, instant) => engine?.warpToCase(id, instant),
      onCloseCase: () => engine?.closeCase(),
      onScrubPhase: u => engine?.scrubPhase(u),
      onScrubState: active => engine?.setScrubbing(active),
      onToggleLcZoom: (oldWin, newWin) => engine?.preserveLcDay(oldWin, newWin),
      onTogglePhasePlay: () => engine?.togglePhasePlay(),
      onTogglePhaseTrack: () => engine?.togglePhaseTrack(),
      onFlySolar: () => engine?.goFreeStop('sun'),
      onVisitAlphaCen: () => engine?.warpToCase('ALPHA_CEN'),
      onReturnMilkyWay: () => engine?.goFreeStop('sun_gal'),
      onSetAlphaCenFocus: m => engine?.setStageFocus?.(m),
      onToggleAlphaCenOrbits: () => engine?.toggleStageOrbits?.() ?? false,
      onFreeStop: w => engine?.goFreeStop(w),
      onClearSolarFocus: () => engine?.clearSolarFocus?.(),
      onToggleSolarOrbits: () => engine?.toggleSolarOrbits?.(),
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
    btnFreeSurvey.classList.toggle('is-on', on);
    btnFreeSurvey.setAttribute('aria-pressed', String(on));
    const sLeg = document.getElementById('surveyLegend');
    if (sLeg) sLeg.hidden = !on;
    // If toggled while sitting inside the Milky Way, gently step back to the Cosmic Web so the user immediately sees the real galaxies
    if (on && engine.mode === 'free' && engine.freeDomain === 'cosmic' && engine.freePos.length() < 18) {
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

  window.addEventListener('keydown', ev => {
    if (document.body.classList.contains('loading')) return;
    const tag = ev.target?.tagName;
    const k = ev.key.toLowerCase();
    if (document.body.classList.contains('has-gate')) {
      if (k === 'escape') hud.leaveCinema();
      if (k === 'f' && !ev.repeat && !ev.ctrlKey && !ev.metaKey && !ev.altKey) document.getElementById('btnGateFull')?.click();
      return;
    }
    if (k === 'escape') {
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
      if (engine.mode === 'case') {
        const acFoc = engine.getStageFocus?.();
        if (acFoc && acFoc !== 'full' && acFoc !== 'ab') { engine.setStageFocus?.('full'); return; }
        engine.closeCase();
      }
      else if (engine.mode === 'free' && engine.hasSolarFocus) engine.clearSolarFocus();
      else if (hud.isSolarCardOpen?.()) hud.hideSolarCard?.();
      else if (engine.mode === 'free') engine.setMode('map');
      return;
    }
    // A modal <dialog> (Methods, PNG viewer) owns the keyboard: only I may toggle Methods closed, so
    // Space/arrows scroll the dialog instead of seeking or hiding the HUD behind it.
    if (document.querySelector('dialog[open]') && k !== 'i') return;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (k === ' ' && tag === 'BUTTON') return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (engine.mode === 'free') {
      if (k === 'w' || k === 'arrowup') { if (k === 'arrowup') ev.preventDefault(); engine.keys.f = 1; }
      if (k === 's' || k === 'arrowdown') { if (k === 'arrowdown') ev.preventDefault(); engine.keys.b = 1; }
      if (k === 'a' || k === 'arrowleft') { if (k === 'arrowleft') ev.preventDefault(); engine.keys.l = 1; }
      if (k === 'd' || k === 'arrowright') { if (k === 'arrowright') ev.preventDefault(); engine.keys.r = 1; }
      if (k === ' ') { ev.preventDefault(); engine.keys.u = 1; }
      if (k === 'q') engine.keys.d = 1;
      if (ev.key === 'Shift') engine.keys.boost = 1;
    } else if (k === ' ') {
      ev.preventDefault();
      if (engine.mode === 'film') engine.togglePlay();
      else if (engine.mode === 'case') hud.setPhasePlayLabel(engine.togglePhasePlay());
    } else if (k === 'w' || k === 'a' || k === 's' || k === 'd') {
      if (engine.mode === 'map') {
        engine.setMode('free');
        if (k === 'w') engine.keys.f = 1;
        if (k === 's') engine.keys.b = 1;
        if (k === 'a') engine.keys.l = 1;
        if (k === 'd') engine.keys.r = 1;
      } else if (engine.mode === 'case') {
        if (k === 'w') engine.keys.f = 1;
        if (k === 's') engine.keys.b = 1;
        if (k === 'a') engine.keys.l = 1;
        if (k === 'd') engine.keys.r = 1;
      }
    }
    if (k === 'arrowleft' && engine.mode === 'film') engine.seek(engine.time - 5);
    if (k === 'arrowright' && engine.mode === 'film') engine.seek(engine.time + 5);
    if (k === 'e') engine.setMode(engine.mode === 'free' ? 'map' : 'free');
    if (k === 'b' && engine.mode === 'map') hud.toggleDock?.();
    if (k === 'h') toggleHudVisibility();
    if (k === 'p') { void engine.captureScreenshot(); }
    if (ev.key === '?') setHelpOpen();
    if (k === 'c') document.getElementById('btnCc').click();
    if (k === 'm') {
      void (async () => {
        const on = await audio.enable(!audio.enabled);
        hud.syncAudioUi?.({ ...audio.getMix(), enabled: !!on });
      })();
    }
    if (k === 'i') {
      const dlg = document.getElementById('methodsDialog');
      if (dlg.open) dlg.close(); else dlg.showModal();
    }
    if (k === 'f' && !ev.repeat) document.getElementById('btnFull').click();
    if (k >= '1' && k <= '7' && !ev.ctrlKey && !ev.metaKey) {
      const act = narration.acts[parseInt(k, 10) - 1];
      if (act) engine.seek(act.start + 0.05);
    }
  });
  window.addEventListener('keyup', ev => {
    const k = ev.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') engine.keys.f = 0;
    if (k === 's' || k === 'arrowdown') engine.keys.b = 0;
    if (k === 'a' || k === 'arrowleft') engine.keys.l = 0;
    if (k === 'd' || k === 'arrowright') engine.keys.r = 0;
    if (k === ' ') engine.keys.u = 0;
    if (k === 'q') engine.keys.d = 0;
    if (ev.key === 'Shift') engine.keys.boost = 0;
  });

  hud.syncAudioUi?.(audio.getMix());
  if (showGate) {
    hud.showStartGate?.();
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
