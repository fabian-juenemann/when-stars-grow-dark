// Proof mode: the panel at the edge, and what the picture does while somebody asks.
// While nobody asks, the picture is drawn as if this file did not exist. The words are worked
// out between frames and only after the view has changed.
import { Matrix4 } from 'three';
import { Recede } from '/saltkit/engine/recede.js';
import { partsIn } from './picture-caption.js';
import { classesOf, proofOf } from './proof.js';
import { createProofLine } from './proof-line.js';

// Linear light of what steps back. The film curve presses dark light down further, so a middle
// tone (140 to 180 of 255) ends at about a fifth, and a bright core stays a little lighter.
// Where the class that is asked for has only a sky or small things to show, that would be a nearly
// black picture. Three times the light keeps the main body readable there: Proxima b is then as
// bright as Uranus is at a tenth.
export const FLOOR = .1, DIM = .3;
const FADE = .45, ARRIVED = 250, MOVED = 1200, RESTED = 5000, CALM = 2000;
const CLOCK = { now: () => performance.now(), later: (act, ms) => setTimeout(act, ms), stop: id => clearTimeout(id) };

/**
 * view(veil): null where the line does not belong, otherwise { key, away }. A new key is a new
 * view. away is true during a flight, and veil is what covers the picture on the way.
 */
export function createProofMode({ app, stage, camera, glare, view, reduced, onTap, starSets, onReadMore, makeLine = createProofLine, page = globalThis.window, time = CLOCK, idle = globalThis.requestIdleCallback ?? (act => setTimeout(act, 0)) }) {
  const recede = stage.own(new Recede({ floor: FLOOR, seconds: FADE }));
  let line = null, key = null, scene = null, known = new Map(), away = false, timer = null, due = 0, calm = null, calmed = null, told = [], asked = null, stuck = false, sun = null, turn = 0, era = 0, closed = false, pace = MOVED;
  let lastView = null, lastStarSets = null;
  const events = new AbortController(), { signal } = events;
  const pose = new Matrix4(), lens = new Matrix4(), draw = () => { if (!stage.disposed) stage.request(1); };

  // A large program can hold a frame back, so nothing is prepared under a moving hand. As in engine.js
  // the other buttons of a mouse move nothing. A hand may let go anywhere, also in another window.
  const hands = new Set(), busy = () => away || closed || hands.size > 0;
  stage.canvas?.addEventListener('pointerdown', ({ pointerType, button, pointerId }) => { if (pointerType !== 'mouse' || button === 0) hands.add(pointerId); }, { signal });
  for (const name of ['pointerup', 'pointercancel']) page?.addEventListener(name, ({ pointerId }) => { hands.delete(pointerId); }, { signal, capture: true });
  page?.addEventListener('blur', () => hands.clear(), { signal });

  // Sorts what is on screen. True if something is new among it.
  function sort(parts) {
    const before = known;
    known = classesOf(stage.scene, camera, parts);
    recede.assign(known);
    sun = known.get(stage.scene.getObjectByName('The Sun (Sol) Body'));
    return [...known.keys()].some(object => !before.has(object));
  }
  // Something of another class that cannot step back would stay bright and seem to belong to the answer. It happens
  // only if a graphics driver refuses a program. Then the words answer alone and the picture stays as it is.
  const sticks = is => is !== null && [...known].some(([object, group]) => group !== is && recede.keepsLight(object, stage.renderer));
  // How far the rest steps back is decided once for each question in each view, so a moving camera changes nothing.
  function turnTo(is) {
    const question = is && is + '|' + key;
    if (question && question !== asked) recede.floor = told.find(entry => entry.is === is)?.slight ? DIM : FLOOR;
    asked = question;
    stuck = sticks(is);
    recede.setFocus(stuck ? null : is);
    draw();
  }
  // Whatever ends a question comes through here, so that nothing of it goes on: no timer, no preparation
  // and no dimmed light. In the same picture the light comes back in a fade, otherwise at once.
  function release(fade = false) {
    era++;
    turn++;
    time.stop(timer);
    time.stop(calm);
    timer = calm = calmed = asked = null;
    if (fade) recede.setFocus(null); else recede.release();
    if (recede.active) draw();
  }
  // The words first, at once. The picture follows as soon as its programs are linked.
  function answer(is) {
    recede.seconds = reduced() ? 0 : FADE;
    if (is === null) return release(true);
    if (recede.focus === null) sort();
    if (!recede.isReady(stage.renderer, is)) return void link(4);
    turnTo(is);
  }
  async function link(pauseMs) {
    const mine = ++turn;
    const done = await recede.prepare(stage, { pauseMs, shouldYield: () => busy() || mine !== turn }).catch(() => false);
    // A later call goes on where this one stopped.
    if (mine !== turn || closed || away) return;
    if (!done) calmed = null;
    if (line.asked === null || !done && hands.size) return;
    turnTo(line.asked);
  }

  function plan(ms) {
    const at = time.now() + ms;
    if (timer !== null && due <= at) return;
    time.stop(timer);
    due = at;
    const mine = era;
    timer = time.later(() => idle(() => { if (mine === era) report(); }, { timeout: 400 }), ms);
  }
  function report() {
    timer = null;
    if (closed || away || key === null || stage.disposed) return;
    scene = stage.scene;
    // Where nothing changes, the next look can wait longer. The bodies still move, so it never stays away.
    const parts = partsIn(scene, camera, true), proof = proofOf(scene, camera, parts);
    told = proof.classes;
    pace = line.show(proof) ? MOVED : Math.min(2 * pace, RESTED);
    if (line.asked !== null) {
      const fresh = sort(parts);
      // Also after the graphics card was reset, when every program is gone.
      if (!recede.isReady(stage.renderer, line.asked)) return void link(16);
      // No frame without a reason: a view at rest stays at rest while somebody reads.
      if (!fresh && asked === line.asked + '|' + key && stuck === sticks(line.asked)) return;
      return turnTo(line.asked);
    }
    // A moment after the arrival, link what the first question needs. Once for each view.
    if (calmed !== key) calm ??= time.later(() => {
      calm = null;
      if (busy() || line.asked !== null || stage.scene !== scene) return;
      calmed = key;
      sort();
      // One class alone has nothing that could step back.
      if (new Set(known.values()).size > 1 && !recede.isReady(stage.renderer)) void link(40);
    }, CALM);
  }

  return {
    get line() { return line; },
    get recede() { return recede; },
    setView(info) { lastView = info; line?.setView?.(info); },
    setStarSets(state) { lastStarSets = state; line?.setStarSets?.(state); },
    /** The answer for the picture as it is now, for tests and tools. */
    read: () => proofOf(stage.scene, camera),
    /** Once per frame, after the camera and the scene are set. A view at rest draws no frames and costs nothing here. */
    sync(veil) {
      const next = view(veil);
      if (!next) {
        if (key !== null) { key = scene = null; away = false; line.hide(); release(); }
        return;
      }
      if (!line) {
        line = makeLine(app, { onAsk: answer, onTap, starSets, onReadMore });
        if (lastView) line.setView?.(lastView);
        if (lastStarSets) line.setStarSets?.(lastStarSets);
      }
      // The words and the light of another scene. The next look comes as soon as after an arrival.
      if (scene && stage.scene !== scene) { key = scene = null; line.away(); release(); }
      if (next.away) {
        if (!away || key === null) { away = true; line.away(); release(true); }
        key = next.key;
        return;
      }
      const moved = !pose.equals(camera.matrixWorld) || !lens.equals(camera.projectionMatrix);
      if (moved) { pose.copy(camera.matrixWorld); lens.copy(camera.projectionMatrix); }
      if (moved || away || next.key !== key) pace = MOVED;
      if (away || next.key !== key) { away = false; key = next.key; plan(ARRIVED); } else plan(pace);
    },
    /** Once per frame, after the last change of a material. */
    before(dt) {
      // The first frame after a pause brings the whole pause along.
      if (recede.update(Math.min(dt, 1 / 30), stage.renderer)) draw();
      // The only light with lens glare is the Sun, and the glare goes with its disc. Its fourth number is
      // the brightness that counts as seen, so it steps back too and the glare fades evenly.
      if (recede.active && glare.count) glare.uniforms.saltGlareLight.value[0].multiplyScalar(recede.presence(sun));
    },
    dispose() { closed = true; events.abort(); release(); known.clear(); line?.dispose(); }
  };
}
