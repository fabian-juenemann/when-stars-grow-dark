import { OPENING_LEVEL, menuMusic, allowOpeningAudio, openingMuted, rememberOpeningSound } from './opening-music.js';
import { CUTS, END, TITLE, SCORE_RATE, markPrologueSeen, openingPoint, openingIntensity,
  openingScale, openingHalo, offerPrologue, openingAccents } from './opening-sky.js';

const byId = id => document.getElementById(id);
const tones = ['186,211,255', '225,234,255', '255,243,221', '255,219,179', '249,186,148'];
function colour(value) {
  return tones[!Number.isFinite(value) ? 2 : value < .45 ? 0 : value < .95 ? 1 :
    value < 1.65 ? 2 : value < 2.45 ? 3 : 4];
}

function pointImage(rgb) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const ctx = sprite.getContext('2d');
  if (!ctx) return null;
  const light = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [r, a] of [[0, 1], [.075, 1], [.155, .8], [.235, .24], [.37, .077], [.76, .015], [1, 0]]) {
    light.addColorStop(r, 'rgba(' + rgb + ',' + a + ')');
  }
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 64, 64);
  return sprite;
}

// One raster per viewport. Only the changing stars and the type are animated,
// by the compositor, so that they keep moving while the scenes are prepared. Never upload a second WebGL sky or wake the film renderer.
function drawSky(root, catalogue, animate, signal) {
  const canvas = byId('openingSky');
  const sky = byId('openingLights');
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return () => {};
  const images = new Map(tones.map(key => [key, pointImage(key)]));
  const points = [], accents = new Map(openingAccents(catalogue).map(a => [a.star, a]));
  for (const s of catalogue || []) {
    const point = openingPoint(s.gal_l, s.gal_b);
    if (!point) continue;
    const [x, y] = point;
    const tint = colour(s.bp_rp);
    const accent = accents.get(s);
    const mag = Number.isFinite(s.g_mag) ? s.g_mag : 16;
    const weight = Math.max(.02, Math.min(1, (17 - mag) / 7));
    if (!accent) {
      points.push({ x, y, image: images.get(tint), weight });
      continue;
    }
    const star = document.createElement('i');
    star.style.left = (x * 100) + '%';
    star.style.top = (y * 100) + '%';
    star.style.setProperty('--colour', tint);
    star.style.setProperty('--size', (.62 + .55 * weight).toFixed(3));
    sky.append(star);
    const { delay, g } = accent;
    // A star that fades is clearly visible well before its cue.
    // The image scale is an editorial emphasis, not an angular diameter.
    const visible = value => ({
      opacity: Math.min(1, openingIntensity(value) * (g < 1 ? 1.65 : 1)),
      transform: 'scale(' + openingHalo(value).toFixed(4) + ')'
    });
    const quiet = visible(1), change = visible(g);
    Object.assign(star.style, quiet);
    // Each change is an editorial transition, without filling observation gaps.
    // The brighter stars settle again, the missing light returns with the title.
    animate(star, [quiet, change], delay, .9);
    animate(star, [change, quiet], g > 1 ? delay + 1.7 : TITLE + .1, g > 1 ? 1.1 : 2.2, 'forwards');
  }
  let frame = 0;
  function paint() {
    frame = 0;
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    const scale = openingScale(w, h, devicePixelRatio);
    canvas.width = Math.floor(w * scale);
    canvas.height = Math.floor(h * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.fillStyle = '#010205';
    context.fillRect(0, 0, w, h);
    context.globalCompositeOperation = 'lighter';
    const base = Math.min(1.38, Math.max(.85, Math.sqrt(w * h / 1300000)));
    for (const { x, y, weight, image } of points) {
      if (!image) continue;
      const shade = Math.min(1, Math.hypot((x - .5) * 2.6, (y - .5) * 5));
      const size = base * (4 + 11 * weight * weight);
      context.globalAlpha = (.24 + .63 * weight) * (.08 + .92 * shade * shade);
      context.drawImage(image, x * w - size / 2, y * h - size / 2, size, size);
    }
  }
  paint();
  window.addEventListener('resize', () => {
    if (!frame) frame = requestAnimationFrame(paint);
  }, { signal });
  return () => {
    if (frame) cancelAnimationFrame(frame);
    canvas.width = canvas.height = 1;
    sky.replaceChildren();
    images.clear();
    points.length = 0;
  };
}

// The film and the prologue share a device but no playing sources.
// The recording is fetched only by a sound request. Joining late, returning
// from a pause or recovering audio always uses the current visual time.
function openingScore(audio, url, seconds, signal, underTitle, message) {
  let track, channel, playing, revision = 0;
  let timeout;
  function stop() {
    revision++;
    clearTimeout(timeout);
    if (playing) {
      const { source, volume } = playing;
      const t = source.context.currentTime;
      const level = volume.gain.value;
      volume.gain.cancelScheduledValues(t);
      volume.gain.setValueAtTime(level, t);
      volume.gain.setTargetAtTime(0, t, .018);
      try { source.stop(t + .10); } catch {}
      playing = null;
    }
    channel?.release();
    channel = null;
  }
  async function start() {
    stop();
    const version = revision;
    try {
      channel = audio.openScoreChannel();
      if (!channel) throw Error();
      const { context, resume } = channel;
      if (!track) {
        const request = fetch(url, { signal }).then(r => {
          if (!r.ok) throw Error();
          return r.arrayBuffer();
        }).then(data => context.decodeAudioData(data));
        track = request;
        // A failure while paused must not poison the next attempt.
        request.catch(() => { if (track === request) track = null; });
      }
      const [buffer] = await Promise.race([
        Promise.all([track, resume]),
        new Promise((_, reject) => { timeout = setTimeout(reject, 5500); })
      ]);
      if (version !== revision || signal.aborted) return;
      clearTimeout(timeout);
      if (context.state !== 'running') throw Error();
      const offset = seconds();
      if (offset >= END - .25) { stop(); return; }
      const source = context.createBufferSource(), volume = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = SCORE_RATE;
      source.connect(volume).connect(context.destination);
      source.onended = () => { source.disconnect(); volume.disconnect(); };
      const { music } = audio.getMix();
      const level = OPENING_LEVEL * Math.min(1, music > 0 ? music : .85);
      const now = context.currentTime;
      const env = [[0, .88], [12, .91], [15, .95], [18, .80], [21, .5],
        [TITLE - .18, 1.09], [24, 1.04], [25.4, .72], [26.65, .12], [END, 0]];
      volume.gain.setValueAtTime(0, now);
      const join = Math.min(END - .01, offset + .12);
      const next = env.findIndex(([t]) => t >= join);
      const [t0, v0] = env[next - 1], [t1, v1] = env[next];
      const at = v0 + (v1 - v0) * (join - t0) / (t1 - t0);
      volume.gain.linearRampToValueAtTime(level * at, now + join - offset);
      for (const [t, value] of env.slice(next)) {
        volume.gain.linearRampToValueAtTime(level * value, now + t - offset);
      }
      source.start(now, offset * SCORE_RATE);
      source.stop(now + END - offset + .02);
      playing = { source, volume };
      underTitle();
    } catch {
      if (version !== revision || signal.aborted) return;
      stop();
      track = null;
      message();
    }
  }
  return { start, stop, dispose() { stop(); track = null; } };
}

export function prepareOpening(params, showGate) {
  let storage;
  try { storage = window.localStorage; } catch {}
  const supported = typeof Element.prototype.animate === 'function';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const auto = showGate && supported && offerPrologue(params, storage, reduce.matches);
  if (auto) document.body.classList.add('opening-pending');

  return function attach({ audio, url, catalogue, menu, display = null }) {
    const replay = byId('btnGateIntro'), gate = byId('startGate'), root = byId('prologue');
    const words = byId('openingWords'), title = byId('openingTitle');
    const sound = byId('openingSound'), pause = byId('openingPause'), skip = byId('openingSkip');
    const notice = byId('openingNotice');
    const field = byId('openingField'), choice = byId('openingChoice');
    const listen = byId('openingWithSound'), quiet = byId('openingQuiet');
    const skyEvents = new AbortController();
    const cues = [];
    let releaseSky;
    function prepareSky() {
      if (releaseSky || skyEvents.signal.aborted) return;
      releaseSky = drawSky(field, catalogue, (...cue) => cues.push(cue), skyEvents.signal);
    }
    function releaseBackdrop() {
      page.abort();
      skyEvents.abort();
      releaseSky?.();
      releaseSky = null;
      cues.length = 0;
    }
    document.body.classList.remove('opening-pending');
    replay.hidden = !supported;
    const gateMusic = byId('btnGateMusic');
    const gateSound = byId('btnGateSound');
    const page = new AbortController();
    const onPage = { signal: page.signal };
    let wantsMusic = false;
    let calm = async () => {};
    const muted = openingMuted(storage);
    const canPlay = () => {
      const mix = audio.getMix();
      return mix.musicEnabled && mix.music > 0;
    };
    const offerSound = () => {
      if (muted || !canPlay() || params.get('intro') === '0' || document.hidden) return false;
      let policy;
      try { policy = navigator.getAutoplayPolicy?.(audio.ctx); } catch {}
      return allowOpeningAudio(audio.ctx, policy);
    };
    const bed = menuMusic(audio, () => {
      wantsMusic = false;
      if (!gate.hidden) gateMusic.hidden = !canPlay();
    });
    function setSound(on) {
      if (page.signal.aborted) return;
      rememberOpeningSound(storage, on);
      wantsMusic = on && canPlay();
      gateMusic.hidden = true;
      if (wantsMusic && !document.hidden) void bed.start();
      else bed.stop();
    }
    function enterMenu(preference, playing = false, completed = false) {
      // Keep exactly one sky and one heading, including when a visit skips
      // the opening. The last cue of each star supplies its resting state.
      gate.prepend(field, title);
      gate.dataset.in = completed && !reduce.matches ? 'title' : 'still';
      gate.removeAttribute('inert');
      byId('gatePrepWrap').setAttribute('aria-live', 'polite');
      menu(preference);
      prepareSky();
      for (const [star, frames] of cues) Object.assign(star.style, frames.at(-1));
      wantsMusic = playing && canPlay();
      gateMusic.hidden = wantsMusic || !canPlay() || gateSound.getAttribute('aria-pressed') !== 'true';
      if (wantsMusic && !document.hidden) void bed.start();
      else bed.stop();
    }
    function visibility() {
      if (gate.hidden || !wantsMusic) return;
      if (document.hidden) bed.pause();
      else void bed.start();
    }
    function leave(withSound) {
      wantsMusic = false;
      bed.stop(withSound ? .68 : .09);
    }
    gateMusic.addEventListener('click', () => {
      setSound(true);
      gateSound.focus({ preventScroll: true });
    }, onPage);
    document.addEventListener('visibilitychange', visibility, onPage);
    replay.addEventListener('click', () => show(true), onPage);
    if (auto) show(false);
    else enterMenu(muted ? false : undefined, offerSound());
    // The full film rehearsal can still be running after the Story click.
    // The HUD releases the sky only once it has actually hidden the menu.
    return { setSound, leave, releaseBackdrop, calm: () => calm() };

    function show(replaying) {
      if (!root.hidden || !supported || gate.classList.contains('is-preparing')) return;
      wantsMusic = false;
      bed.stop(.23);
      const events = new AbortController();
      const { signal } = events;
      const motions = [], moves = [];
      let clock, userPaused = false, paused = false, audible = false;
      let choosing = !replaying;
      let preference = !replaying && muted ? false : undefined;
      const seconds = () => Math.min(END, Math.max(0, (clock?.currentTime || 0) / 1000));
      const underTitle = () => { void bed.start(() => signal.aborted ? 0 : END - seconds()); };
      const score = openingScore(audio, url, seconds, signal, underTitle, () => {
        audible = false;
        controls();
        notice.textContent = 'Sound unavailable. Select sound to try again.';
      });
      const reduced = reduce.matches;
      function animate(node, frames, delay, duration, fill = 'both') {
        const motion = node.animate(frames, {
          duration: duration * 1000, delay: delay * 1000, fill, easing: 'linear'
        });
        motions.push(motion);
        for (let i = 1; i < frames.length; i++) {
          const a = frames[i - 1], b = frames[i];
          if (a.opacity === b.opacity && a.transform === b.transform) continue;
          moves.push([delay + duration * (a.offset ?? 0), delay + duration * (b.offset ?? 1)]);
        }
        return motion;
      }
      // Resolves once nothing here moves for the next 0.7 s. The browser draws text, stars and the 3D
      // scenes on one graphics thread, so a large upload during a fade would make it stutter.
      calm = async () => {
        while (clock && !paused && !signal.aborted) {
          const now = seconds();
          const move = moves.find(([from, to]) => from < now + .7 && to > now);
          if (!move) return;
          await new Promise(done => {
            setTimeout(done, (move[1] - now) * 1000 + 20);
            signal.addEventListener('abort', done, { once: true });
          });
        }
      };
      function controls() {
        sound.dataset.audible = String(audible);
        sound.textContent = audible ? 'Mute' : 'Play with sound';
        pause.textContent = userPaused ? 'Resume' : 'Pause';
        root.classList.toggle('is-playing', audible && !paused);
      }
      function sync() {
        if (choosing || signal.aborted) return;
        const wait = userPaused || document.hidden;
        if (wait !== paused) {
          paused = wait;
          for (const motion of motions) paused ? motion.pause() : motion.play();
        }
        if (!paused && audible) void score.start();
        else {
          score.stop();
          bed.stop();
        }
        controls();
      }
      function mute() {
        notice.textContent = '';
        audible = !audible;
        preference = audible;
        rememberOpeningSound(storage, preference);
        if (audible) userPaused = false;
        sync();
      }
      function toggle() {
        userPaused = !userPaused;
        sync();
      }
      function finish(event) {
        if (signal.aborted) return;
        // A tab put into the back/forward cache before a choice should
        // still offer both options when the visitor comes back.
        if (choosing && event?.type === 'pagehide') return;
        if (choosing) preference = false;
        score.dispose();
        events.abort();
        for (const motion of motions) { motion.onfinish = null; motion.cancel(); }
        choice.hidden = true;
        root.hidden = true;
        root.classList.remove('is-playing', 'choosing-sound');
        words.replaceChildren();
        document.body.classList.remove('opening-active');
        markPrologueSeen(storage);
        enterMenu(preference, audible && event?.type !== 'pagehide', event?.type === 'finish');
      }
      function key(event) {
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        const k = event.key.toLowerCase();
        if (k === 'tab') {
          const items = choosing ? [listen, quiet] : [sound, pause, skip];
          const i = items.indexOf(document.activeElement);
          const last = items.length - 1;
          const next = i < 0 ? (event.shiftKey ? last : 0) : (i + (event.shiftKey ? last : 1)) % items.length;
          event.preventDefault();
          items[next].focus({ preventScroll: true });
        } else if (choosing && k !== 'escape') {
          // Leave native button activation to the browser. Neither M nor
          // Space on the dialog should start playback before the choice.
          if (event.repeat && (k === ' ' || k === 'enter')) event.preventDefault();
        } else if (k === 'escape' || k === 'm' || (k === ' ' && event.target.tagName !== 'BUTTON')) {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (!event.repeat) (k === 'escape' ? finish : k === 'm' ? mute : toggle)();
        }
      }
      function begin(withSound) {
        if (signal.aborted || clock) return;
        if (choosing) {
          choosing = false;
          preference = withSound;
          rememberOpeningSound(storage, withSound);
        }
        choice.hidden = true;
        root.classList.remove('choosing-sound');
        root.setAttribute('aria-label', 'Opening sequence');
        root.setAttribute('aria-describedby', 'openingTranscript');
        root.focus({ preventScroll: true });
        audible = withSound;
        for (const cue of cues) animate(...cue);
        const pages = [];
        for (const [delay, duration, a, b] of CUTS) {
          const p = document.createElement('p');
          p.textContent = a;
          if (b) p.append(' ', document.createElement('br'), b);
          words.append(p);
          pages.push([p, delay, duration]);
        }
        byId('openingTranscript').textContent = CUTS.map(c => c.slice(2).join(' ')).join(' ');
        for (const [p, delay, duration] of pages) {
          const edge = (reduced ? .04 : .52) / duration;
          animate(p, [{opacity: 0}, {opacity: 1, offset: edge},
            {opacity: 1, offset: 1 - edge}, {opacity: 0}], delay, duration);
        }
        // The first complete title frame coincides with the chord. Only
        // the light changes. Its position comes from the same CSS in both views.
        const scale = reduced ? 'none' : 'scale(1.038)';
        animate(field, [{ opacity: 1, transform: 'none' },
          { opacity: .43, transform: 'none', offset: .21 },
          { opacity: .43, transform: 'none', offset: .48, easing: 'cubic-bezier(.36, 0, .18, 1)' },
          { opacity: 1, transform: scale }], 20.15, END - 20.15);
        clock = animate(title, [{ opacity: 0 }, { opacity: 1, offset: .10 }, { opacity: 1 }],
          TITLE - .61, END - TITLE + .61);
        clock.onfinish = finish;
        sync();
      }
      function choose(withSound) {
        if (!choosing || signal.aborted) return;
        // Keep the audio resume in the original click or tap on iOS.
        try { begin(withSound); } catch { finish(); }
        // The whole screen comes with the sound, from the same click. The start screen keeps the choice.
        void display?.start({ on: withSound, last: false });
      }
      try {
        gate.classList.remove('is-visible');
        gate.hidden = true;
        gate.setAttribute('inert', '');
        byId('app').setAttribute('inert', '');
        byId('gatePrepWrap').setAttribute('aria-live', 'off');
        document.body.classList.add('has-gate', 'opening-active');
        root.prepend(field);
        words.after(title);
        root.hidden = false;
        notice.textContent = '';
        prepareSky();
        if (choosing) {
          root.classList.add('choosing-sound');
          root.setAttribute('aria-label', 'When Stars Grow Dark. Choose how to start');
          root.removeAttribute('aria-describedby');
          choice.hidden = false;
          const full = display?.offered;
          byId('openingListenText').textContent = full ? 'Start with sound and fullscreen' : 'Start with sound';
          quiet.textContent = full ? 'Start without sound or fullscreen' : 'Continue without sound';
          listen.addEventListener('click', () => choose(true), { signal });
          quiet.addEventListener('click', () => choose(false), { signal });
        }
        sound.addEventListener('click', mute, { signal });
        pause.addEventListener('click', toggle, { signal });
        skip.addEventListener('click', finish, { signal });
        window.addEventListener('keydown', key, { capture: true, signal });
        window.addEventListener('pagehide', finish, { signal });
        page.signal.addEventListener('abort', finish, { signal });
        document.addEventListener('visibilitychange', sync, { signal });
        root.focus({ preventScroll: true });
        if (replaying) begin(canPlay() && gateSound.getAttribute('aria-pressed') === 'true');
      } catch {
        // The entry screen must always remain available.
        finish();
      }
    }
  };
}
