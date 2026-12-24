// Browsers can allow Web Audio after an earlier visit. The loader prepares
// the device, then deliberately suspends an idle context. A non-zero clock
// distinguishes that case from a context that has never been allowed to run.
export function allowOpeningAudio(context, policy) {
  if (!context || context.state === 'closed' || context.state === 'interrupted') return false;
  if (policy !== undefined) return policy === 'allowed';
  return context.state === 'running' ||
    (context.state === 'suspended' && context.currentTime > 0);
}

// The Story opens softly beneath the narrator. The opening and the menu step down to that level,
// so that the music does not drop when the film begins.
export const OPENING_LEVEL = .56;
export const MENU_LEVEL = .21;

const MUTE = 'gaia_opening_muted_v1';
export function openingMuted(storage) {
  try { return storage?.getItem(MUTE) === '1'; }
  catch { return false; }
}

export function rememberOpeningSound(storage, enabled) {
  try { storage?.setItem(MUTE, enabled ? '0' : '1'); } catch {}
}

// The menu uses the prepared Wonder loop. Play it from the original seam
// beneath the final G chord. The film still begins at its own first beat.
export function menuMusic(audio, unavailable) {
  let channel, current, timeout, position = 0;
  let revision = 0;
  function stop(fade = .11, hold = false) {
    ++revision;
    clearTimeout(timeout);
    position = hold ? position : 0;
    if (current) {
      const { source, gain, start, offset } = current;
      const now = source.context.currentTime;
      if (hold) position = offset + Math.max(0, now - start);
      const level = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(level, now);
      gain.linearRampToValueAtTime(0, now + fade);
      try { source.stop(now + fade + .01); } catch {}
      current = null;
    }
    channel?.release();
    channel = null;
  }

  async function start(untilTitleEnds) {
    if (channel) {
      // Skipping a still silent part of the opening advances the queued
      // source immediately. Natural entry keeps the same playing source.
      if (untilTitleEnds || !current || current.start <= channel.context.currentTime) return;
      stop();
    }
    const mix = audio.getMix();
    if (!mix.musicEnabled || !mix.music || mix.enabled) return;
    const version = ++revision;
    try {
      channel = audio.openScoreChannel();
      if (!channel) throw Error();
      const { context, resume } = channel;
      const [buffer] = await Promise.race([
        Promise.all([audio.prepareScore(), resume]),
        new Promise((_, reject) => { timeout = setTimeout(reject, 6500); })
      ]);
      if (version !== revision) return;
      clearTimeout(timeout);
      if (context.state !== 'running' || !buffer) throw Error();
      const source = channel.menuLoop(buffer);
      if (!source) throw Error();
      const volume = context.createGain();
      const { gain } = volume;
      const lead = Math.max(0, untilTitleEnds?.() || 0);
      const when = context.currentTime + Math.max(0, lead - 2.95);
      const offset = position % ((source.loopEnd || buffer.duration) - source.loopStart);
      const level = MENU_LEVEL * mix.music;
      gain.value = 0;
      gain.setValueAtTime(0, when);
      gain.linearRampToValueAtTime(level, when + Math.max(.56, Math.min(2.24, lead)));
      source.connect(volume).connect(context.destination);
      source.onended = () => { source.disconnect(); volume.disconnect(); };
      source.start(when, source.loopStart + offset);
      current = { source, gain, start: when, offset };
    } catch {
      if (version !== revision) return;
      stop();
      unavailable();
    }
  }
  return { start, stop, pause: () => stop(.07, true) };
}
