// Where can I go from here? One row of round pictures that follows the flight. A picture never stands without its name. A place with more
// inside opens in the same row. The panel about the place stands open beside it and folds away at its edge.
import { SOLAR_INFO } from './solar-info.js';
import { DEEP_SKY_NEBULAE } from './scene-nebulae.js';

const $ = id => document.getElementById(id), words = list => list ? list.split(' ') : [];
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export const PLANETS = ['sun', 'mercury', 'venus', 'earth_solar', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
export const SMALL = ['pluto', 'ceres', 'bennu', 'comet67p', 'halley'];
export const CRAFT = ['gaia', 'jwst', 'iss', 'tess', 'roman', 'parker', 'juno', 'cassini', 'rosetta', 'voyager'];
const MOONS = { mars: 'phobos deimos', jupiter: 'io europa ganymede callisto', saturn: 'mimas enceladus tethys dione rhea titan iapetus',
  uranus: 'miranda ariel umbriel titania oberon', neptune: 'triton', pluto: 'charon', earth_solar: 'moon' };
const NEAR = { sun: 'parker', earth_solar: 'iss gaia jwst tess roman', jupiter: 'juno', saturn: 'cassini', comet67p: 'rosetta' };
const HOMES = [...PLANETS, 'pluto', 'comet67p'];
const around = key => [...words(MOONS[key]), ...words(NEAR[key])];
/** The body whose neighbourhood a place belongs to: Jupiter for Io, Jupiter itself, or null. */
export const homeOf = key => HOMES.includes(key) ? around(key).length ? key : null : HOMES.find(home => around(home).includes(key)) ?? null;
const moonsOf = key => { const n = words(MOONS[key]).length; return n ? n === 1 ? '1 moon to visit' : n + ' moons to visit' : ''; };

/** The stars that were examined one by one, by the kind of cause in the table of the study: [kind, name, picture]. The groups and their counts
 * come from the table, and together they are all of these stars. Three of them have no picture of a cause, because none is known or none is one. */
export const KINDS = [['eclipsing', 'Suns in front of suns', 'eclipsing-binary'], ['spots', 'Dark spots', 'starspot-rotation'], ['dust', 'Dust', 'dust-cloud'],
  ['gas disc', 'Disc of gas', 'be-star-envelope'], ['pulsation', 'Swelling stars', 'none'], ['outburst', 'Outburst', 'brightening-outburst'],
  ['small body', 'Small dark body', 'exoplanet-transit'], ['other', 'Rare causes', 'none'], ['undecided', 'Still open', 'none'], ['measurement', 'Not the star itself', 'none']];
/** Stars of one kind. The finds come first, in the order of the table. */
export const ofKind = (stars, kind) => stars.filter(star => star.cause_kind === kind).sort((a, b) => (a.showcase_index ?? 1e6) - (b.showcase_index ?? 1e6));

export const NEBULAE = [['M42_ORION', 'Orion', 'orion'], ['M16_PILLARS', 'Pillars', 'pillars'], ['NGC3324_CARINA', 'Carina', 'carina'], ['M1_CRAB', 'Crab', 'crab'],
  ['NGC7293_HELIX', 'Helix', 'helix'], ['M57_RING', 'Ring', 'ring'], ['NGC6543_CATEYE', "Cat's Eye", 'cateye'], ['NGC7635_BUBBLE', 'Bubble', 'bubble'],
  ['MYCN18_HOURGLASS', 'Hourglass', 'hourglass'], ['M2_9_TWINJET', 'Twin Jet', 'twinjet']];
export const VIEWS = [['galaxy', 'From above', 'The whole disc'], ['galaxy_face', 'Spiral arms', 'Face on'], ['galaxy_edge', 'From the side', 'Dust in profile'],
  ['galaxy_bar', 'The bar', 'In the centre'], ['galaxy_arm', 'Inside an arm', 'Among the stars'], ['solar_sky', 'Our night sky', 'Seen from the Sun']];
/** The places of each level that is not the Solar System. */
export const LEVEL_PLACES = {
  cosmos: ['observable', 'cmb', 'web', 'CL_SLOAN', 'CL_BOOTES_VOID', 'giants'],
  web: ['local_group', 'CL_VIRGO', 'CL_PERSEUS', 'CL_COMA', 'CL_LANIAKEA', 'CL_SLOAN', 'CL_BOOTES_VOID', 'observable'],
  group: ['galaxy', 'LMC', 'SMC', 'M31', 'M33', 'web']
};
const NAMES = { gaia: 'Gaia', jwst: 'James Webb', iss: 'Space Station', tess: 'TESS', roman: 'Roman', parker: 'Parker', juno: 'Juno', cassini: 'Cassini', rosetta: 'Rosetta',
  voyager: 'Voyager 1', bennu: 'Bennu', ceres: 'Ceres', halley: "Halley's Comet", comet67p: 'Comet 67P', galaxy: 'Milky Way', M31: 'Andromeda', M33: 'Triangulum',
  solar: 'Solar System', SGR_A: 'Black hole', alpha_cen: 'Nearest stars', LMC: 'Large Cloud', SMC: 'Small Cloud', moon: 'Moon', sun: 'Sun', local_group: 'Neighbours',
  web: 'Cosmic Web', observable: 'All we can see', cmb: 'Oldest light', CL_VIRGO: 'Virgo', CL_COMA: 'Coma', CL_PERSEUS: 'Perseus', CL_LANIAKEA: 'Laniakea',
  CL_SLOAN: 'Great Wall', CL_BOOTES_VOID: 'The great void', giants: 'Giants' };
const NOTES = { solar: 'Our home', alpha_cen: '4 light years', SGR_A: 'In the centre', LMC: 'Small galaxy', SMC: 'Small galaxy', galaxy: 'Our galaxy', M31: 'Big neighbour',
  M33: 'Spiral galaxy', local_group: 'Nearby galaxies', web: 'Real galaxies', observable: 'From outside', cmb: 'Early universe', CL_VIRGO: 'Galaxy cluster',
  CL_COMA: 'Galaxy cluster', CL_PERSEUS: 'Galaxy cluster', CL_LANIAKEA: 'Our region', CL_SLOAN: 'Many galaxies', CL_BOOTES_VOID: 'Almost empty', giants: 'Sizes compared',
  earth_solar: 'Moon, spacecraft', moon: 'Our only one', gaia: 'Star mapper', jwst: 'Space telescope', iss: 'Above Earth', tess: 'Planet hunter', roman: 'Space telescope',
  parker: 'At the Sun', juno: 'At Jupiter', cassini: 'At Saturn', rosetta: 'At Comet 67P', voyager: 'Farthest out', pluto: 'Dwarf planet', ceres: 'Dwarf planet',
  bennu: 'Asteroid', comet67p: 'Comet', halley: 'Comet' };
const PICTURES = { observable: 'universe', solar: 'planets', local_group: 'M31' };
export const nameOf = key => NAMES[key] ?? SOLAR_INFO[key]?.name ?? key;
export const pictureOf = key => PICTURES[key] ?? key;

/** Close to a body, a nebula or a galaxy the picture and its panel are enough. The circles belong to the space between the places. */
const WIDE = /^(web|observable|cmb|local_group|galaxy.*|solar_sky|CL_.*|view:.*)$/;
const FOLDED = 'gaia_panel_folded_v1', NARROW = 700;

/** travel(key) flies to a stop. wake() brings the edges of the picture back. */
export function createPlaces(engine, hud, { travel, wake }) {
  const body = document.body, row = $('qRow'), fold = $('qAsk');
  // level: where the flight is. set: the group that the visitor opened. focus: the chosen place. spot: where the camera came to rest there.
  let level = '', shown = '', set = null, away = false, focus = null, spot = null, mine = false, began = 0, still = 0, last = '';
  const visit = (id, model) => engine.warpToCase(id, false, model);
  const examined = engine.allStars.filter(star => star.plain_en), finds = examined.filter(star => star.isShowcase), kinds = KINDS.filter(([kind]) => ofKind(examined, kind).length);
  const count = n => n === 1 ? '1 star' : n.toLocaleString('en-GB') + ' stars';
  // The row holds a handful of stars. All of them stand in the Star Map, so a circle opens it with this kind chosen.
  const inMap = kind => { if (engine.mode !== 'map') $('modeMap')?.click(); document.querySelector(`.f-pill[data-filter="kind:${kind}"]`)?.click(); };

  function orb(key, { name = nameOf(key), note = NOTES[key] ?? moonsOf(key), picture = pictureOf(key), go = () => travel(key) } = {}) {
    const button = element('button'), image = element('img');
    button.type = 'button'; button.dataset.key = key;
    image.src = `./assets/places/${picture}.webp`; image.alt = ''; image.draggable = false; image.width = image.height = 50;
    button.append(image, element('b', '', name));
    if (note) button.append(element('small', '', note));
    button.addEventListener('click', event => { go(); if (event.detail) button.blur(); });
    return button;
  }
  function back(name, go) {
    const button = element('button', 'q-back');
    button.type = 'button'; button.ariaLabel = 'Back to ' + name;
    button.append(element('i', '', '‹'), element('b', '', name));
    button.addEventListener('click', go);
    return button;
  }
  const up = (name, then) => back(name, () => { set = null; away = true; then?.(); });
  const open = name => () => { set = name; };
  const all = keys => keys.map(key => orb(key));
  const ROWS = {
    cosmos: () => all(LEVEL_PLACES.cosmos), web: () => all(LEVEL_PLACES.web), group: () => all(LEVEL_PLACES.group),
    galaxy: () => [
      // Without the reports of the study there are no groups. The list of all stars stands in for them.
      orb('stars', { name: 'Dimming stars', note: 'Seen by Gaia', picture: 'kind_eclipsing-binary', go: kinds.length ? open('stars') : () => $('btnExploreStars')?.click() }),
      orb('nebulae', { name: 'Nebulae', note: 'Clouds of gas', picture: 'neb_orion', go: open('nebulae') }),
      orb('alpha_cen', { go: () => visit('ALPHA_CEN') }), orb('solar'), orb('SGR_A', { go: () => visit('SGR_A') }),
      orb('views', { name: 'Milky Way', note: 'Six views', picture: 'galaxy', go: open('views') }), orb('LMC'), orb('SMC')
    ],
    stars: () => [up('Milky Way', () => { if (engine.mode === 'case') travel('galaxy'); }), ...ROWS.kinds()],
    kinds: () => kinds.map(([kind, name, picture]) => orb(kind, { name, note: count(ofKind(examined, kind).length), picture: 'kind_' + picture,
      go: ofKind(finds, kind).length ? open('kind:' + kind) : () => inMap(kind) })),
    kind: kind => {
      const [, , picture] = KINDS.find(([name]) => name === kind), most = ofKind(examined, kind).length, told = ofKind(finds, kind).slice(0, 7);
      return [back('All kinds', () => { set = 'stars'; }), ...told.map(star => orb(star.id, { name: star.title_en ?? star.showcase_title, note: '', picture: 'kind_' + (star.competing_models?.[0]?.id ?? picture), go: () => visit(star.id) })),
        ...most > told.length ? [orb('all', { name: `All ${most.toLocaleString('en-GB')}`, note: 'In the Star Map', picture: 'galaxy', go: () => inMap(kind) })] : []];
    },
    nebulae: () => [up('Milky Way', () => { if (engine.freeStopKey?.startsWith('nebula:')) travel('galaxy'); }),
      ...NEBULAE.map(([id, name, picture]) => orb('nebula:' + id, { name, picture: 'neb_' + picture }))],
    views: () => [up('Milky Way'), ...VIEWS.map(([key, name, note]) => orb(key, { name, note }))],
    solar: () => [...all(PLANETS), orb('small', { name: 'Small worlds', note: 'Comets, Pluto', picture: 'comet67p', go: open('small') }),
      orb('craft', { name: 'Spacecraft', note: CRAFT.length + ' to visit', picture: 'jwst', go: open('craft') })],
    small: () => [up('Planets'), ...all(SMALL)],
    craft: () => [up('Planets'), ...all(CRAFT)],
    planet: home => [up('Planets'), orb(home, { note: '' }), ...around(home).map(key => orb(key, { note: NOTES[key] ?? 'Moon' }))]
  };
  /** Draws a row once: 'galaxy', 'kind:dust', 'planet:mars'. */
  function show(want) {
    if (want === shown) return false;
    // Whoever walks the row with the keyboard stays in it when it changes.
    const inside = row.contains(document.activeElement), [name, part] = want.split(':');
    shown = want; row.dataset.row = want; row.replaceChildren(...ROWS[name](part)); row.scrollLeft = 0;
    if (inside) row.firstElementChild?.focus();
    return true;
  }
  const widthOf = room => (innerWidth > NARROW ? Math.max(74, Math.min(104, Math.floor((innerWidth - room - 32) / Math.max(row.children.length, 1)) - 4)) : 104) + 'px';

  function near() {
    const radii = engine.solarFocusRadii;
    if (engine.freeDomain === 'solar') return radii != null && radii < (body.classList.contains('q-in') ? 9 : 8);
    return !!topic() && !WIDE.test(focus);
  }
  // The names in the picture stay during the flight and a few seconds after the arrival.
  function tell() { body.classList.add('q-told'); began = still = performance.now(); }
  function rest() {
    const now = performance.now(), camera = engine.camera;
    if (!spot && engine.freeDomain === 'cosmic' && now - still > 600) spot = engine.freePos?.clone?.() ?? null;
    const eye = [...camera.position.toArray(), ...camera.quaternion.toArray(), ...(engine.freePos?.toArray?.() ?? [])].map(v => v.toPrecision(3)).join();
    if (eye !== last) { last = eye; still = now; }
    if (began && (now - still > 5000 || now - began > 14000)) { began = 0; body.classList.remove('q-told'); }
  }

  // The panel of a place is open from the start. It folds away at its edge and then stays folded, from place to place, until somebody opens
  // it. Nebulae, galaxies and clusters have a panel of their own, other views have the one about the picture. On a phone a panel would cover
  // the picture, so it starts folded there.
  const stored = () => { try { return localStorage.getItem(FOLDED); } catch { return null; } };
  const keep = value => { try { localStorage.setItem(FOLDED, value); } catch {} };
  body.classList.toggle('q-card', stored() ? stored() === 'no' : innerWidth > NARROW);
  const card = () => ['solarCard', 'nebulaCard'].map($).find(panel => panel && !panel.hidden);
  const about = () => { const panel = $('viewInfoPanel'); return panel && !panel.hidden && panel.getClientRects().length ? panel : null; };
  // Each write to the page costs a new layout, so a value goes there only when it is a new one.
  const put = (node, name, value) => { if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value); };
  function drop() { if (mine) { mine = false; hud.hideNebulaCard(); hud.hideSolarCard(); } }
  function setFolded(folded) {
    keep(folded ? 'yes' : 'no'); body.classList.toggle('q-card', !folded);
    // At a planet the panel belongs to the visit and only folds. Any other one is closed.
    if (folded) { drop(); hud.hideNebulaCard(); if (!engine.solarFocusKey) hud.hideSolarCard(); if (about()) $('viewInfoBtn').click(); }
    sync();
    // The focus must not stay in a panel that is gone.
    const now = document.activeElement;
    if (folded && !fold.hidden && (!now || now === body || !now.getClientRects().length)) fold.focus({ preventScroll: true });
  }
  /** Opens the panel of the chosen place, or null once the camera has left it. */
  function topic() {
    if (engine.mode !== 'free' || engine.freeDomain !== 'cosmic' || !focus) return null;
    const place = engine.freePos, nebula = focus.startsWith('nebula:');
    if (spot && place && place.distanceTo(spot) > (nebula ? .15 : Math.max(.8, spot.length() * .2))) return null;
    if (nebula) { const field = DEEP_SKY_NEBULAE.find(n => n.id === focus.slice(7)); return field ? () => hud.showNebulaCard(field) : null; }
    const key = focus.replace('view:', '').split(':')[0];
    return SOLAR_INFO[key] && key !== 'sun' ? () => hud.showSolarCard(key, { isOrbit: false }) : null;
  }
  function sync() {
    const reveal = topic(), wanted = body.classList.contains('q-card'), button = $('viewInfoBtn'), line = $('proofLine');
    if (mine && !reveal) drop();
    if (reveal && !card() && wanted) { mine = true; reveal(); }
    const own = card(), ready = engine.mode === 'free' && !own && button && line && !line.hidden && !line.classList.contains('is-away');
    if (ready && wanted && !about()) button.click();
    const panel = own ?? about(), on = !!panel && wanted;
    fold.hidden = !panel && !reveal && !ready;
    fold.setAttribute('aria-expanded', on); fold.ariaLabel = on ? 'Fold the panel away' : 'About this place'; fold.textContent = on ? '›' : 'i';
    const box = on ? panel.getBoundingClientRect() : null, wide = !!box && box.width > innerWidth * .6, side = box && !wide ? innerWidth - box.left : 0;
    put(fold, 'right', side ? side + 10 + 'px' : '');
    put(fold, 'top', box ? wide ? Math.max(30, box.top - 26) + 'px' : Math.max(80, box.top + 22) + 'px' : '');
    body.classList.toggle('q-wide', wide);
    const low = side && !body.classList.contains('q-in') && box.bottom > innerHeight - 124 ? side : 0;
    put(body, '--q-side', low + 'px'); put(row, '--q-w', widthOf(low));
  }
  fold.addEventListener('click', event => { setFolded(body.classList.contains('q-card') && !!(card() ?? about())); if (event.detail) fold.blur(); });
  // The cross of a panel folds it for the next places too.
  function closing(event) {
    if (!event.isTrusted || !body.matches('.q-free.q-card') || !event.target.closest?.('#btnSolClose, #btnNebClose, #viewInfoClose')) return;
    event.preventDefault(); event.stopImmediatePropagation(); setFolded(true);
  }
  document.addEventListener('click', closing, true);
  // Details at a name asks for the panel, also after it was folded away.
  const asked = event => { if (body.matches('.q-free:not(.q-card)') && event.target.closest?.('#pinReader .pin-more')) { keep('no'); body.classList.add('q-card'); } };
  document.addEventListener('click', asked, true);
  // I folds the panel or brings it back. Escape closes whatever is on top: if that was the panel, it stays folded.
  function keyed(event) {
    if (!body.matches('.q-free:not(.in-case, .hud-hidden, .cinema-view)') || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
      document.querySelector('dialog[open]') || event.target.closest?.('input, textarea, select')) return;
    if (event.key.toLowerCase() === 'i' && !fold.hidden) { event.preventDefault(); event.stopImmediatePropagation(); fold.click(); }
    if (event.key === 'Escape' && body.classList.contains('q-card') && (card() ?? about())) setTimeout(() => { if (engine.mode === 'free' && !(card() ?? about())) setFolded(true); });
  }
  addEventListener('keydown', keyed, true);

  return {
    tell,
    /** The Star Map has its list and its kinds at the left, so it needs no second row for them. */
    map() {
      if (level !== 'map') { level = 'map'; set = null; drop(); }
      fold.hidden = true; body.classList.remove('q-in');
    },
    /** at: the level of the journey. flown: the visitor flew by hand since the last stop, so no place is the current one. */
    update(at, flown) {
      const raw = String((engine.freeDomain === 'solar' ? engine.solarFocusKey : engine.freeStopKey) ?? '').replace('visit:', '');
      const now = { earth: 'earth_solar', ALPHA_CEN: 'alpha_cen' }[raw] ?? (raw || null);
      const next = { observable: 'cosmos', web: 'web', local_group: 'group', galaxy: 'galaxy' }[at] ?? 'solar';
      if (next !== level) { level = next; set = null; tell(); }
      if (now !== focus) {
        focus = now; spot = null; drop(); tell();
        if (!set && finds.some(star => star.id === now)) set = 'stars';
        if (level === 'solar' && now) {
          away = false;
          if (set && !(set === 'small' ? SMALL : CRAFT).includes(now)) set = null;
          if (!set && !homeOf(now)) set = SMALL.includes(now) ? 'small' : CRAFT.includes(now) ? 'craft' : null;
        }
      }
      const home = level === 'solar' && !set && !away && homeOf(focus);
      if (show(home ? 'planet:' + home : set ?? level)) wake();
      body.classList.toggle('q-in', near()); rest(); sync();
      const current = !(flown && engine.freeDomain === 'cosmic') && focus;
      for (const button of row.children) { const now = String(!!current && button.dataset.key === current); if (button.getAttribute('aria-current') !== now) button.setAttribute('aria-current', now); }
    },
    dispose() { document.removeEventListener('click', closing, true); document.removeEventListener('click', asked, true); removeEventListener('keydown', keyed, true); row.replaceChildren(); fold.hidden = true; }
  };
}
