// Star Map uses the existing camera projections. Only the captions may move
// to the opposite side of a source. The canvas still picks unlabelled points.
const bounds = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const artefact = item => !!item.is_artefact || item.showcase_group === 'artefact_lesson';
const line = (...parts) => parts.filter(Boolean).join(' · ');
const placeNames = { SUN: 'Sun', ALPHA_CEN: 'Alpha Centauri', M31: 'Andromeda', M33: 'Triangulum' };
const placeTypes = { 'black-hole': 'Black hole', galaxy: 'Galaxy', nebula: 'Nebula', giant: 'Scale model', cluster: 'Galaxy cluster' };

function description(item, context, nucleus) {
  const title = item.publicId || item.shortId || item.id;
  const name = item.shortName && item.shortName !== title ? item.shortName : '';
  if (context) {
    const home = item.id === 'SUN', alpha = item.id === 'ALPHA_CEN';
    const kind = home ? 'Our star' : alpha ? 'Nearby stars' : placeTypes[item.kind];
    const action = home ? 'Visit the Solar System' : item.kind === 'nebula' ? 'View the nebula' :
      item.kind === 'galaxy' ? 'View the galaxy' : 'View details';
    const details = item.kind === 'nebula' ? line(item.telescope, item.wavelength) :
      item.kind === 'galaxy' ? '' : item.kind === 'cluster' ? 'Compressed distance scale' : name;
    return {
      title, action, details,
      caption: placeNames[item.id] || (item.shortId || title).replace(/^★\s*/, ''),
      meta: line('Reference', kind, item.distLabel || item.headlineMetric)
    };
  }
  const art = artefact(item);
  const metric = String(item.headlineMetric || '');
  const bright = item.event_sign === 'brightening' || metric.startsWith('+');
  const change = metric.endsWith('%') ? metric.replace(/^[+-]/, '') +
    (art ? ' apparent change' : bright ? ' rise' : ' dip') : '';
  // The six-digit abbreviations in the catalogue can coincide. The final
  // eight digits differ for all but a few of the 2,648 stars.
  const source = String(item.source_id || item.id || '');
  const code = /^\d{9,}$/.test(source) ? 'Gaia …' + source.slice(-8) : item.shortId || title;
  const named = item.isShowcase || item.showcase_title;
  const label = named && name ? name.replace(/^The\s+/i, '') : code;
  return {
    title: name || title,
    caption: art ? 'Artefact · ' + label : label,
    details: line(art ? 'Instrumental artefact' : nucleus ? 'Possible active galactic nucleus' : '', name ? title : '', item.shape_group_id),
    meta: line('Gaia', change, nucleus ? 'Direction only' : item.distLabel),
    action: nucleus ? 'Visit source' : 'Fly to star'
  };
}

export function createMapLabels({host, tip, canvas, blockers, sun, visit, isNucleus}) {
  host.removeAttribute('aria-hidden');
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', 'Gaia sources and reference objects on the map');
  host.style.display = 'none';
  tip.removeAttribute('aria-hidden');
  tip.setAttribute('role', 'tooltip');
  const fields = ['strong','span','span','small'].map(tag => document.createElement(tag));
  tip.replaceChildren(...fields);
  const panels = blockers.filter(Boolean);
  const blocked = [];
  let dirty = true, width = 0, height = 0, half = 13, compact = false, open = false;
  const invalidate = () => { dirty = true; };
  const resize = new ResizeObserver(invalidate);
  const changes = new MutationObserver(invalidate);
  for (const panel of panels) {
    resize.observe(panel);
    changes.observe(panel, {attributes: true, attributeFilter:['class', 'hidden']});
    panel.addEventListener('transitionend', invalidate);
  }
  window.addEventListener('resize', invalidate);
  const coarse = window.matchMedia('(pointer: coarse)');
  coarse.addEventListener?.('change', invalidate);

  // Read the panel bounds together only on entry or after a UI change.
  function measure() {
    layoutFrame.revision = 0;
    dirty = false;
    width = window.innerWidth;
    height = window.innerHeight;
    half = coarse.matches ? 22 : 13;
    compact = width < 720 || height < 480;
    blocked.length = 0;
    for (const panel of panels) {
      if (panel.hidden) continue;
      const rect = panel.getBoundingClientRect();
      if (rect.width && rect.height) blocked.push(rect);
    }
    layout();
  }

  // Lay out sight lines once per change of usable screen area. The grid
  // ranks existing projections. It never supplies positions for a marker.
  let cellSize = 96, columns = 0, rows = 0, area = 0, nameBudget = 0;
  let cells = [], order = [];
  const incumbents = new Map();
  function layout() {
    let l = 8, r = width-8, t = 8, b = height-14;
    for (const rect of blocked) {
      if (rect.height > height*.42) {
        if (rect.right < width*.54) l = Math.max(l, rect.right+8);
        if (rect.left > width*.54) r = Math.min(r, rect.left-8);
      }
      if (rect.width > width*.54) {
        if (rect.bottom < height*.5) t = Math.max(t, rect.bottom+8);
        if (rect.top >= height*.45) b = Math.min(b, rect.top-8);
      }
    }
    const w = Math.max(100, r-l), h = Math.max(100, b-t);
    area = w*h;
    nameBudget = 0;
    incumbents.clear();
    cellSize = bounds(Math.round(Math.sqrt(area/115)), compact ? 68 : 92, 152);
    columns = 1+2*Math.ceil(width/(2*cellSize));
    rows = 1+2*Math.ceil(height/(2*cellSize));
    // Keep an aiming point at the camera centre and spread the rest over
    // the exposed sky. Every candidate is ranked by the same geometry.
    const sights = [[width*.5,height*.5],[l+w*.74,t+h*.33],[l+w*.25,t+h*.68],
      [l+w*.32,t+h*.27],[l+w*.72,t+h*.74],[l+w*.52,t+h*.76]];
    cells = Array.from({length: columns*rows}, (_,index) => {
      const x = width*.5 + (index%columns - (columns-1)*.5)*cellSize;
      const y = height*.5 + (Math.floor(index/columns) - (rows-1)*.5)*cellSize;
      let rank = Infinity;
      for (let k=0; k<sights.length; k++) {
        const [u,v] = sights[k];
        rank = Math.min(rank,(x-u)**2 + (y-v)**2 + k*cellSize*cellSize*.085);
      }
      const radius = cellSize*.5 + half;
      const clear = !collides(x-radius, y-radius, x+radius, y+radius);
      return {x, y, rank, clear, point:null, points:[], count:0, score:Infinity};
    });
    order = cells.slice().sort((a,b) => a.rank-b.rank);
  }

  function columnAt(x) { return bounds(Math.floor((x-width*.5)/cellSize + columns*.5),0,columns-1); }
  function rowAt(y) { return bounds(Math.floor((y-height*.5)/cellSize + rows*.5),0,rows-1); }

  // Check only the cells intersecting the proposed label or button. Include
  // sources whose annotations are suppressed but whose dots remain clickable.
  function overlapsSource(left, top, right, bottom, except) {
    const first = columnAt(left), last = columnAt(right), end = rowAt(bottom);
    for (let r=rowAt(top); r<=end; r++) {
      for (let c=first; c<=last; c++) {
        const cell = cells[r*columns+c];
        for (let i=0; i<cell.count; i++) {
          const p = cell.points[i];
          if (p.id !== except && p.x >= left && p.x <= right && p.y >= top && p.y <= bottom) return true;
        }
      }
    }
    return false;
  }

  function consider(p, home) {
    const {x,y} = p;
    if (!home.clear && collides(x-half,y-half,x+half,y+half)) return;
    const previous = incumbents.get(p.id);
    // Keep an existing pin in its cell a little past the boundary. A
    // caption stays attached until the view has moved a useful distance.
    const retain = previous && Math.abs(x-previous.x) < cellSize*0.9 && Math.abs(y-previous.y) < cellSize*0.9;
    const cell = retain ? previous : home;
    const dx = x-cell.x, dy = y-cell.y;
    const named = retain && live.get(p.id)?.side !== 'none';
    const score = named ? -Infinity : dx*dx + dy*dy - (retain ? 0.17*cellSize*cellSize : 0);
    if (score < cell.score || (score === cell.score && p.id < cell.point.id)) {
      cell.score = score;
      cell.point = p;
    }
  }

  function collides(left, top, right, bottom) {
    if (left < 8 || right > width - 8 || top < 8 || bottom > height - 14) return true;
    for (const b of blocked) {
      if (right > b.left - 8 && left < b.right + 8 && bottom > b.top - 8 && top < b.bottom + 8) return true;
    }
    return false;
  }

  const live = new Map(), spare = [];
  let reader = null, readerId = null, readerW = 0, readerH = 0, tipX = null, tipY = null;
  function dismiss() {
    if (tip.hidden) return false;
    if (reader) {
      reader.node.removeAttribute('aria-describedby');
      reader.node.classList.remove('is-reading');
      reader = null;
    }
    readerId = null;
    tip.hidden = true;
    host.classList.remove('has-tip');
    return true;
  }
  function position(x, y) {
    const w = readerW, h = readerH;
    const dx = 32, dy = 32;
    // A card beside the pointer should not invade the dock merely because
    // the source is close to its edge. Constrain both axes before trying sides.
    let x0 = 8, y0 = 8, x1 = width - 8, y1 = height - 14;
    for (const b of blocked) {
      if (y >= b.top - h/2 && y <= b.bottom + h/2) {
        if (b.right <= x) x0 = Math.max(x0, b.right+8);
        if (b.left >= x) x1 = Math.min(x1, b.left-8);
      }
      if (x >= b.left - w/2 && x <= b.right + w/2) {
        if (b.bottom <= y) y0 = Math.max(y0, b.bottom+8);
        if (b.top >= y) y1 = Math.min(y1, b.top-8);
      }
    }
    const left = x1-x0 >= w ? bounds(x-w*.32, x0, x1-w) : bounds(x-w*.32, 8, width-w-8);
    const top = y1-y0 >= h ? bounds(y-h*.5, y0, y1-h) : bounds(y-h*.5, 8, height-h-14);
    let tx = left, ty = y + dy;
    if (collides(tx, ty, tx+w, ty+h)) {
      ty = y - dy - h;
      if (collides(tx, ty, tx+w, ty+h)) {
        ty = top;
        tx = x + dx;
        if (collides(tx, ty, tx+w, ty+h)) {
          tx = x - dx - w;
          if (collides(tx, ty, tx+w, ty+h)) {
            tx = left;
            ty = bounds(y < height * .5 ? y + dy : y - h - dy, 8, height - h - 14);
          }
        }
      }
    }
    tx = Math.round(tx);
    ty = Math.round(ty);
    if (tx !== tipX || ty !== tipY) {
      tip.style.transform = 'translate(' + tx + 'px,' + ty + 'px)';
      tipX = tx;
      tipY = ty;
    }
  }
  function read(item, slot, x, y) {
    if (!open || !item || item.nonClickable) return dismiss();
    const resized = dirty;
    if (dirty) measure();
    if (item.id !== readerId || slot !== reader) {
      dismiss();
      reader = slot;
      readerId = item.id;
      const data = slot?.data || description(item, item.isContext || item.isHome, isNucleus(item));
      fields[0].textContent = data.title;
      fields[1].textContent = data.meta;
      fields[2].textContent = data.details;
      fields[3].textContent = data.action + ' ›';
      if (slot) {
        slot.node.setAttribute('aria-describedby', tip.id);
        slot.node.classList.add('is-reading');
      }
      host.classList.add('has-tip');
      tip.hidden = false;
      readerW = 0;
    }
    // Read text size once per new source. Moving across the same star, tabbing
    // within its label and camera motion reuse the cached box.
    if (!readerW || resized) {
      const rect = tip.getBoundingClientRect();
      readerW = rect.width;
      readerH = rect.height;
    }
    position(x, y);
  }
  function hover(info) {
    if (!info?.item) return dismiss();
    const pin = live.get(info.item.id);
    read(info.item, pin || null, pin?.x ?? info.x, pin?.y ?? info.y);
  }
  for (const event of ['pointerleave', 'pointerdown', 'wheel']) {
    canvas.addEventListener(event, dismiss, {passive: true});
  }
  window.addEventListener('blur', dismiss);

  function makeSlot() {
    const node = document.createElement('button');
    node.type = 'button';
    const caption = document.createElement('span');
    node.appendChild(caption);
    const slot = {node, caption};
    function reveal() { read(slot.item, slot, slot.x, slot.y); }
    function close() { if (reader === slot) dismiss(); }
    node.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') reveal(); });
    node.addEventListener('pointerleave', () => { if (document.activeElement !== node) close(); });
    node.addEventListener('focus', reveal);
    node.addEventListener('blur', close);
    node.addEventListener('keydown', event => {
      if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
    });
    node.addEventListener('pointerdown', () => { slot.pressed = slot.item.id; });
    node.addEventListener('click', event => {
      event.stopPropagation();
      if (event.detail && slot.pressed && slot.pressed !== slot.item.id) return;
      dismiss();
      visit(slot.item.id);
    });
    host.appendChild(node);
    return slot;
  }

  // Reuse a small set of native buttons. A button under keyboard focus is
  // never repurposed for another source while it still owns focus.
  const selected = [], used = new Set();
  const levels = Array.from({length: 5}, () => []);
  let count = 0, nStars = 0, nPlaces = 0, nBlackHoles = 0;

  function choose(p, item, context, priority = false) {
    if (!p?.visible || item.nonClickable || used.has(item.id)) return;
    const {x, y} = p;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (collides(x-half, y-half, x+half, y+half)) return;
    // Keep an airy gap even where several thousand catalogue points project
    // to the same part of the Milky Way. Never push a point out of its place.
    const spacing = priority ? half * 2 + 3 : compact ? 50 : 64;
    for (let i=0; i<count; i++) {
      const q = selected[i];
      if (Math.abs(q.x-x) < spacing && Math.abs(q.y-y) < spacing) return;
    }
    const pin = selected[count] ||= {};
    pin.item = item;
    pin.x = x;
    pin.y = y;
    pin.context = context;
    used.add(item.id);
    count++;
    if (context) {
      nPlaces++;
      if (item.kind === 'black-hole' && item.id !== 'SGR_A') nBlackHoles++;
    } else nStars++;
  }

  function room(i, x0, x1, y) {
    if (collides(x0, y-13, x1, y+13)) return false;
    if (overlapsSource(x0, y-10, x1, y+10, selected[i].item.id)) return false;
    for (let j=0; j<count; j++) {
      if (i === j) continue;
      const q = selected[j];
      if (Math.abs(q.y-y) < half+16 && x0 < q.x+half+6 && x1 > q.x-half-6) return false;
      if (j < i && Math.abs(q.y-y) < 33 && x0 < q.right+12 && x1 > q.left-12) return false;
    }
    return true;
  }

  function show(activeId, mapDist) {
    for (const [id,slot] of live) {
      if (used.has(id)) continue;
      if (reader === slot) dismiss();
      if (document.activeElement === slot.node) slot.node.blur();
      slot.node.style.display = 'none';
      live.delete(id);
      spare.push(slot);
    }
    // Spend more of the available space on names as the camera moves in.
    // Separate thresholds for adding and removing a name avoid flicker.
    const zoom = bounds(1.7 / (mapDist + .44), .2, 1.65);
    const budget = bounds(area * zoom / (compact ? 162000 : 265000), 1, compact ? 2 : 6);
    if (!nameBudget || Math.abs(budget-nameBudget) > .64) nameBudget = Math.round(budget);
    let starNames = nameBudget;
    let placeQuota = compact ? 1 : 2;
    for (let i=0; i<count; i++) {
      const p = selected[i], {item,x,y,context} = p;
      const active = item.id === activeId;
      let slot = live.get(item.id);
      if (!slot) {
        slot = spare.pop() || makeSlot();
        live.set(item.id, slot);
        slot.node.style.display = '';
        slot.item = item;
        slot.data = description(item, context, !context && isNucleus(item));
        const {title, caption, action} = slot.data;
        slot.node.dataset.pinId = item.id;
        slot.node.setAttribute('aria-label', line(action, title, item.publicId !== title ? item.publicId : ''));
        slot.node.className = 'map-target' +
          (context ? ' is-ctx' : '') + (item.id === 'SUN' ? ' is-sun' : '') +
          (item.kind === 'giant' ? ' is-giant' : '') + (artefact(item) ? ' is-art' : '') +
          (item.is_known_633 || item.showcase_group === 'known_ref' ? ' is-exo' : '');
        slot.caption.textContent = caption;
        slot.labelW = Math.min(174, Math.ceil(12 + caption.length * 7.6));
        slot.caption.style.maxWidth = slot.labelW + 'px';
        slot.side = null;
        slot.active = false;
        slot.crowded = false;
      }
      const node = slot.node;
      // The canvas can disambiguate neighbouring stars with the real pick
      // coordinates. Keep the caption and keyboard button directly usable.
      const crowded = !context && overlapsSource(x-half*2, y-half*2, x+half*2, y+half*2, item.id);
      if (slot.crowded !== crowded) {
        slot.crowded = crowded;
        node.classList.toggle('is-crowded', crowded);
      }
      if (slot.active !== active) {
        slot.active = active;
        node.classList.toggle('is-active', active);
      }
      const tx = Math.round(x*10)/10, ty = Math.round(y*10)/10;
      if (slot.x !== tx) { slot.x = tx; node.style.left = tx + 'px'; }
      if (slot.y !== ty) { slot.y = ty; node.style.top = ty + 'px'; }
      let side = 'none';
      p.left = p.right = NaN;
      const allow = context ? placeQuota > 0 && (item.kind !== 'black-hole' || item.id === 'SGR_A') : starNames;
      if (active || allow) {
        const w = slot.labelW, gap = 12;
        const keepLeft = slot.side === 'left' && room(i, x-gap-w, x-gap, y);
        if (!keepLeft && room(i, x+gap, x+gap+w, y)) {
          side = 'right';
          p.left = x+gap;
          p.right = x+gap+w;
        } else if (keepLeft || room(i, x-gap-w, x-gap, y)) {
          side = 'left';
          p.left = x-gap-w;
          p.right = x-gap;
        }
        if (side !== 'none') {
          if (context) placeQuota--;
          else starNames--;
        }
      }
      if (slot.side !== side) {
        slot.side = side;
        node.dataset.side = side;
      }
      if (reader === slot) position(x, y);
    }
  }

  // The scene reuses a projection only when the camera, viewport and
  // catalogue selection match. Panels, focus and reference objects can
  // still change independently of that projection.
  const layoutFrame = {revision:0, references:[]};
  function unchanged(projected, solar, places, activeId, hideArtefacts, mapDist, focusId) {
    const f = layoutFrame, version = projected.mapLayoutVersion;
    if (!version) { f.revision = 0; return false; }
    let same = f.revision === version && f.stars === projected &&
      f.active === activeId && f.focus === focusId &&
      f.hideArtefacts === hideArtefacts && f.dist === mapDist &&
      f.sunVisible === solar?.visible && f.sunX === solar?.x && f.sunY === solar?.y &&
      f.count === places.length;
    for (let i=0; i<places.length; i++) {
      const p = places[i], q = f.references[i] ||= {};
      if (q.id !== p.id || q.x !== p.x || q.y !== p.y || q.visible !== p.visible || q.depth !== p.depth) {
        same = false;
        q.id = p.id;
        q.x = p.x;
        q.y = p.y;
        q.visible = p.visible;
        q.depth = p.depth;
      }
    }
    if (same) return true;
    f.revision = version;
    f.stars = projected;
    f.active = activeId;
    f.focus = focusId;
    f.hideArtefacts = hideArtefacts;
    f.dist = mapDist;
    f.sunVisible = solar?.visible;
    f.sunX = solar?.x;
    f.sunY = solar?.y;
    f.count = places.length;
    return false;
  }

  function update(projected, solar, places, activeId, hideArtefacts, mapDist = 1.8, rareKind = false) {
    if (!open) { dirty = true; open = true; host.style.display = 'block'; }
    if (dirty) {
      if (!tip.hidden) dismiss();
      measure();
    }
    const focusId = document.activeElement?.dataset?.pinId;
    if (unchanged(projected, solar, places, activeId, hideArtefacts, mapDist, focusId)) return;
    count = nStars = nPlaces = nBlackHoles = 0;
    used.clear();
    for (const level of levels) level.length = 0;
    for (const cell of cells) {
      cell.point = null;
      cell.score = Infinity;
      cell.count = 0;
    }
    for (const p of projected) {
      if (!p.visible || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const home = cells[rowAt(p.y)*columns + columnAt(p.x)];
      home.points[home.count++] = p;
      const item = p.caseObj;
      if (hideArtefacts && p.id !== activeId && artefact(item)) continue;
      if (p.id === focusId || p.id === activeId) choose(p, item, false, true);
      else consider(p, home);
    }
    for (const p of places) {
      if (!p.visible || !p.lm || p.lm.nonClickable) continue;
      const lm = p.lm;
      if (p.id === focusId || p.id === activeId) choose(p, lm, true, true);
      else if (p.id === 'SGR_A' || (lm.kind === 'nebula' && p.depth < lm.viewDist * 2.2)) levels[0].push(p);
      else if (p.id === 'ALPHA_CEN' || lm.kind === 'galaxy') levels[1].push(p);
      else if (lm.kind !== 'black-hole') levels[2].push(p);
      else levels[lm.featuredBh ? 3 : 4].push(p);
    }
    const starLimit = bounds(Math.round(area / (compact ? 41000 : 72000)), compact ? 4 : 7, compact ? 8 : 18);
    // A kind with only a few stars shows them before the Sun and the places, or none would be left where they all stand close to the Sun.
    if (focusId === sun.id) choose(solar, sun, true, true);
    if (rareKind) {
      for (const p of projected) {
        if (nStars >= starLimit) break;
        choose(p, p.caseObj, false, true);
      }
    }
    choose(solar, sun, true, true);
    for (const p of levels[0]) choose(p, p.lm, true);
    const placeLimit = compact ? 3 : 6;
    incumbents.clear();
    for (const cell of order) {
      if (cell.score !== -Infinity || nStars >= starLimit) continue;
      const p = cell.point;
      choose(p, p.caseObj, false);
      if (used.has(p.id)) incumbents.set(p.id, cell);
    }
    for (const cell of order) {
      if (nStars >= starLimit) break;
      const p = cell.point;
      if (!p || cell.score === -Infinity) continue;
      choose(p, p.caseObj, false);
      if (used.has(p.id)) incumbents.set(p.id, cell);
    }
    for (let k=1; k<5 && nPlaces<placeLimit; k++) {
      if (k >= 3 && nBlackHoles) break;
      for (const p of levels[k]) {
        choose(p, p.lm, true);
        if (nPlaces >= placeLimit || (k >= 3 && nBlackHoles)) break;
      }
    }
    show(activeId, mapDist);
  }
  function hide() {
    if (!open) return;
    dismiss();
    open = false;
    host.style.display = 'none';
  }
  return {update, hide, hover, dismiss};
}
