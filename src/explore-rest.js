import { createRestFrame } from '/saltkit/engine/rest-frame.js';

// Keep crossfades moving while the compositor holds the last frame.
export function createExploreRest(stage, audio, canvas, windowRef=window, doc=document) {
  return createRestFrame(stage, {
    canvas, windowRef, doc,
    idleDelay(mix, elapsed, first) {
      if (!mix || !audio.enabled) return 0;
      return first ? 360 : elapsed < 12000 ? 400 : 2400;
    },
    onIdle(mix) { if (mix && audio.enabled) audio.update(mix); }
  });
}
