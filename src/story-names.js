// A few of the gold stars carry a ring and their title, so that a visitor sees where to begin.
// A name keeps its place until its star leaves the picture or the place is taken. New ones come one after the other and stand still.
import { guardStarTap } from './star-index.js';
import { shortTitle } from './star-title.js';

/** How many names stand in the picture, and how far apart their stars are in CSS pixels. */
export const ROOM = { wide: { names: 7, apart: 118 }, small: { names: 4, apart: 72 } };
/** Where a title may stand at its star: the side, and how far up or down as a part of its height. */
const PLACES = [['right', 0], ['left', 0], ['right', .4], ['left', .4], ['right', -.4], ['left', -.4], ['right', .8], ['left', .8], ['right', -.8], ['left', -.8]];
/** A star that crosses the picture faster than this, in CSS pixels a second, gets no name on its way. */
const FAST = 240, PAUSE = 160, NEW_NODES = 3;

/** The areas of a ring and of its title, each as left, top, right, bottom. One box around both would claim room above and below the ring. */
export function boxesAt({ x, y }, [w, h], [side, lift]) {
  const middle = y + lift * h, from = side === 'left' ? x - 20 - w : x + 20;
  return [[x - 14, y - 14, x + 14, y + 14], [from, middle - h / 2, from + w, middle + h / 2]];
}
const meet = (a, b, gap) => a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap;

/**
 * points: the gold stars, best first. live: the names of the last moment as id -> place. view: area as [left, top, right, bottom], taken as a
 * list of such boxes, names and apart from ROOM. fresh: how many new names may come now. size(p) gives the width and height of a title,
 * or null while it is not known. held: the name that has the keyboard may change its side instead of going.
 */
export function chooseNames(points, live, view, size, fresh = Infinity) {
  const put = [], [left, top, right, bottom] = view.area;
  const place = (p, place) => { const room = size(p); if (!room) return false; const boxes = boxesAt(p, room, place);
    return boxes.every(box => box[0] >= left && box[1] >= top && box[2] <= right && box[3] <= bottom && !view.taken.some(b => meet(box, b, 2)) &&
      !put.some(q => q.boxes.some(b => meet(box, b, 6)))) && { point: p, place, boxes }; };
  for (const p of points) {
    const was = live.get(p.id);
    if (!was || put.length >= view.names) continue;
    for (const at of p.id === view.held ? [was, ...PLACES] : [was]) { const kept = place(p, at); if (kept) { put.push(kept); break; } }
  }
  for (const p of points) {
    if (put.length >= view.names || fresh <= 0) break;
    if (live.has(p.id) || p.fast || p.x < left + 14 || p.x > right - 14 || p.y < top + 14 || p.y > bottom - 14 ||
      put.some(q => Math.hypot(q.point.x - p.x, q.point.y - p.y) < view.apart)) continue;
    for (const at of PLACES) { const found = place(p, at); if (found) { put.push(found); fresh--; break; } }
  }
  return put;
}

/** layer: the element that holds the names. visit(id): fly to a star. away(): the name with the keyboard on it leaves, so another element takes over. */
export function createStoryNames(layer, { visit, away = () => {} }) {
  const nodes = new Map(), seen = new Map(), allowTap = guardStarTap(layer);
  let live = new Map(), last = 0, small = false, coming = false;
  // The points of the picture are used again for other stars, so a button keeps the number of its own star.
  function make({ id, caseObj: star }) {
    const title = shortTitle(star.shortName), node = document.createElement('button'), text = document.createElement('span');
    node.type = 'button'; node.className = 'story-name'; node.dataset.object = id;
    node.setAttribute('aria-label', title + '. ' + (star.fromFilm ? 'From the film. ' : '') + 'Fly to this star and hear its story');
    text.textContent = title;
    if (star.fromFilm) text.append(Object.assign(document.createElement('em'), { textContent: 'From the film' }));
    node.append(document.createElement('i'), text);
    node.addEventListener('click', event => { event.stopPropagation(); if (node.classList.contains('on') && allowTap(event)) { hide(); visit(id); } });
    layer.append(node);
    // The dark ground is as wide as the longest line, not as wide as a line may become.
    const lines = document.createRange(); lines.selectNodeContents(text);
    const rects = [...lines.getClientRects?.() ?? []].filter(r => r.width);
    if (rects.length) text.style.width = Math.ceil(Math.max(...rects.map(r => r.right)) - text.getBoundingClientRect().left) + 10 + 'px';
    // A title that is not drawn has no size. It must not be remembered like that.
    if (!text.offsetWidth) { node.remove(); return null; }
    const made = { node, size: [text.offsetWidth, text.offsetHeight], x: NaN, y: NaN };
    nodes.set(id, made);
    return made;
  }
  function clear() { const held = layer.contains?.(document.activeElement); for (const { node } of nodes.values()) node.remove(); nodes.clear(); if (held) away(); }
  function off({ node }) {
    if (!node.classList.contains('on')) return;
    // Asked first, because a browser takes the keyboard from a hidden button at once.
    const held = document.activeElement === node;
    node.classList.remove('on'); node.tabIndex = -1;
    if (held) away();
  }
  function hide() { coming = false; if (!live.size) return; live = new Map(); seen.clear(); for (const made of nodes.values()) off(made); }
  return {
    hide,
    /** points: the gold stars, best first. area: free part of the picture. taken: what stands in it already. now: seconds. */
    update(points, { area, taken, compact }, now) {
      if (small !== compact) { small = compact; clear(); live = new Map(); layer.classList.toggle('is-small', small); }
      const step = now - (seen.time ?? now); seen.time = now;
      for (const p of points) {
        const was = seen.get(p.id); p.fast = !was || step > 0 && Math.hypot(p.x - was.x, p.y - was.y) / step > FAST;
        if (was) { was.x = p.x; was.y = p.y; } else seen.set(p.id, { x: p.x, y: p.y });
      }
      const fresh = (now - last) * 1000 >= PAUSE ? 1 : 0, room = small ? ROOM.small : ROOM.wide;
      // Measuring a title costs a layout, so only a few new ones are made at a time.
      let made = 0, tried = 0;
      const size = p => { const known = nodes.get(p.id)?.size; if (known || tried >= NEW_NODES) return known ?? null; tried++; const node = make(p); if (node) made++; return node?.size ?? null; };
      // The name with the keyboard on it stays as long as there is any room for it.
      const held = points.find(p => live.has(p.id) && nodes.get(p.id)?.node === document.activeElement);
      const put = chooseNames(held ? [held, ...points.filter(p => p !== held)] : points, live, { area, taken, ...room, held: held?.id }, size, fresh), next = new Map(put.map(q => [q.point.id, q.place]));
      const added = put.some(q => !live.has(q.point.id));
      if (added) last = now;
      // Another name can follow as long as something changes, so the picture must not come to rest before that.
      coming = added || !fresh && put.length < room.names || made > 0 || points.some(p => p.fast);
      live = next;
      for (const { point: p, place: [side, lift] } of put) {
        const made = nodes.get(p.id), x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2;
        if (made.x !== x || made.y !== y) { made.x = x; made.y = y; made.node.style.transform = `translate3d(${x - 22}px,${y - 22}px,0)`; }
        if (made.side !== side || made.lift !== lift) { made.side = side; made.lift = lift; made.node.dataset.side = side; made.node.style.setProperty('--lift', lift * made.size[1] + 'px'); }
        if (!made.node.classList.contains('on')) { made.node.classList.add('on'); made.node.tabIndex = 0; }
      }
      for (const [id, made] of nodes) if (!live.has(id)) off(made);
      return put;
    },
    /** More names may follow. */
    get coming() { return coming; },
    has: id => live.has(id)
  };
}
