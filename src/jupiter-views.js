// Two maps of Jupiter. The film and the icon keep the Hubble view with the vivid storm of 2019. The view from Cassini
// and Juno holds the finest detail and both poles. It loads when a visitor asks for it. PLANET-IMAGERY.md has the sources.

// Mean colour of the Cassini map in linear light, weighted by area. Measured on every eighth pixel of a 2048 grid.
export const CASSINI_MEAN = [.5057, .4506, .3633];
// The contrast grows around that mean. The film's tone curve flattens bright clouds, hence the smaller overall share.
const CONTRAST = 1.5, FILM = .66;

// spotU is the place of the Great Red Spot in the map. start - spotU is the same in both views up to a whole turn, so
// the storm stays where it is while the view changes.
export const JUPITER_GRADES = {
  hubble: { file: 'jupiter-4k.webp', spotU: .207, start: .653, grade: [.58, .45, .10, .84], base: [.03, .035, .027], tint: [1, 1, 1] },
  cassini: { file: 'jupiter-cassini-4k.webp', small: 'jupiter-cassini-2k.webp', spotU: .8505, start: .2965,
    grade: [1, 0, .10, .84], base: CASSINI_MEAN.map(v => v * FILM * (1 - CONTRAST)), tint: [CONTRAST * FILM, CONTRAST * FILM, CONTRAST * FILM] }
};

// Shows one of the two maps on the globe. load(file, width) resolves to { map, release }. The second map fills about
// 43 MiB. It stays for a quick return and leaves some seconds after the visitor does.
export function makeJupiterViews({ uniforms, load, small = false, rest = 20000 }) {
  const { cassini } = JUPITER_GRADES;
  // Until the first map arrives, home is the plain globe.
  let home = uniforms.globe.value;
  let view = 'hubble', held = null, loading = null, timer = null, choice = 0, turn = 0, closed = false;
  function put(id) {
    const { grade, base, tint, start } = JUPITER_GRADES[id];
    uniforms.uGrade.value.fromArray(grade);
    uniforms.uBase.value.fromArray(base);
    uniforms.uTint.value.fromArray(tint);
    uniforms.uStart.value = start;
    uniforms.globe.value = id === 'hubble' ? home : held.map;
    view = id;
    clearTimeout(timer);
    timer = id === 'hubble' && held ? setTimeout(drop, rest) : null;
    timer?.unref?.();
  }
  // A map still on its way is given back as soon as it arrives.
  function drop() {
    const gone = held;
    choice++;
    turn++;
    if (view !== 'hubble') put('hubble');
    clearTimeout(timer);
    held = timer = loading = null;
    gone?.release();
  }
  async function ask() {
    const mine = ++turn;
    const got = await (small ? load(cassini.small, 2048) : load(cassini.file, 4096)).catch(() => null);
    if (mine !== turn) return got?.release();
    loading = null;
    held = got;
    if (held) put(view);
  }
  return {
    get view() { return view; },
    // True while the second map is held or on its way.
    get used() { return !!(held || loading); },
    // Resolves to the view on screen, or to null if its map is missing. Only the latest choice counts.
    async set(id) {
      if (closed || !Object.hasOwn(JUPITER_GRADES, id)) return view;
      const mine = ++choice;
      if (id !== 'hubble' && !held) {
        await (loading ??= ask());
        if (closed || mine !== choice) return view;
        if (!held) return null;
      }
      put(id);
      return id;
    },
    // The first map has arrived. It shows at once, or when the visitor returns from the second one.
    setHome(map) {
      home = map;
      if (view === 'hubble') uniforms.globe.value = map;
    },
    drop,
    dispose() { closed = true; drop(); }
  };
}
