// On iOS the score already has an authorised Web Audio context. Normal-speed
// narration shares its clock and mixer, without a new media play request per clip.
export function isAppleTouchDevice(nav = globalThis.navigator) {
  return /iP(?:hone|ad|od)/i.test(nav?.userAgent || '') ||
    (/Mac/i.test(nav?.platform || nav?.userAgent || '') && nav?.maxTouchPoints > 1);
}

// Keep only the cue being played and one look-ahead. Cancelling an obsolete
// request also discards a late decode, which cannot itself be interrupted.
export function loadNarration(ctx, url) {
  const controller = new AbortController();
  const { signal } = controller;
  let cancel;
  const result = (async () => {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) return null;
      const bytes = await response.arrayBuffer();
      if (signal.aborted) return null;
      const clip = await ctx.decodeAudioData(bytes);
      return signal.aborted ? null : clip;
    } catch {
      return null;
    }
  })();
  const cancelled = new Promise(resolve => {
    cancel = () => { controller.abort(); resolve(null); };
  });
  const timer = setTimeout(cancel, 8000);
  return {
    result: Promise.race([result, cancelled]).finally(() => clearTimeout(timer)),
    cancel
  };
}

// A source node plays once. The offset belongs to the clip so a pause, screen
// lock or app switch can resume on a fresh node with the same sample position.
export class BufferedNarration {
  constructor(context, buffer, output, offset = 0) {
    this.context = context;
    this.buffer = buffer;
    this.output = output;
    this.duration = buffer.duration;
    this.offset = Math.max(0, Math.min(offset, buffer.duration));
    this.started = 0;
    this.source = null;
    this.playbackRate = 1;
    this.readyState = 4;
  }

  get paused() { return !this.source; }
  get ended() { return this.currentTime >= this.duration; }
  get currentTime() {
    const elapsed = this.source ? Math.max(0, this.context.currentTime - this.started) : 0;
    return Math.min(this.duration, this.offset + elapsed);
  }

  async play() {
    if (this.source || this.ended) return;
    const source = this.context.createBufferSource();
    source.buffer = this.buffer;
    source.connect(this.output);
    source.onended = () => {
      if (this.source !== source) return;
      this.offset = this.duration;
      this.source = null;
      source.disconnect();
    };
    this.started = this.context.currentTime;
    source.start(0, this.offset);
    this.source = source;
  }

  pause() {
    if (!this.source) return;
    this.offset = this.currentTime;
    const source = this.source;
    this.source = null;
    source.onended = null;
    source.stop();
    source.disconnect();
  }
}
