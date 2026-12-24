// Quiet on-demand view information: a small round "i" button at the right edge opens a panel
// with the view name, one short sentence and closed second-level rows (classes from proof.js,
// the star-set switch at the Milky Way, sources and photographs, and "Read more"). While a class
// row is open, proof-mode.js lets the rest of the picture step back; closing the row ends that.
import { PHOTO_CREDIT, PHOTO_URL } from './galaxy-photos.js';
import { CLASSES } from './proof-sources.js';
import { createStarSetSwitch, STAR_SETS } from './star-set-switch.js';

export const DWELL = 110, GRACE = 160;

export const CLASS_TITLES = {
  measured: 'What is measured',
  rebuilt: 'What is reconstructed',
  supposed: 'What is still a guess',
  drawn: 'What is drawn'
};

// Full, half full, empty and dotted: the four classes can be told apart without colour.
const ring = more => `<circle cx="6.5" cy="6.5" r="5" fill="none" stroke="currentColor" ${more}/>`;
const GLYPHS = {
  measured: '<circle cx="6.5" cy="6.5" r="5" fill="currentColor"/>',
  rebuilt: ring('stroke-width="1.5"') + '<path d="M6.5 1.5a5 5 0 0 0 0 10z" fill="currentColor"/>',
  supposed: ring('stroke-width="1.5"'),
  drawn: ring('stroke-width="1.8" stroke-dasharray=".1 3.04" stroke-linecap="round"')
};

const OWNED_CARDS = ['#solarCard', '#caseDrawer', '#nebulaCard'];
const PHONE_BARS = ['#freeBar', '#centreView', '#morphDock', '#giantsRuler'];

/** The words for one class: what belongs to it here, what to know about it, and the pages to open. */
export function wordsOf({ sentence, notes, from }) {
  const pages = from.filter(source => source.url);
  return { text: [sentence, ...notes].join(' '), lead: pages.length ? (pages.length > 1 ? 'Sources: ' : 'Source: ') : from.length ? from[0].label + '.' : '', pages };
}

/**
 * Who asks for which class. A pointer counts more than the keyboard, and both count more than
 * a class that was kept. onChange gets the class, or null, and the class that is kept.
 */
export function createAsk(onChange, { later = setTimeout, stop = clearTimeout } = {}) {
  let hover = null, focus = null, kept = null, shown = null, held = null, timer;
  const tell = () => {
    const next = hover ?? focus ?? kept;
    if (next === shown && kept === held) return;
    onChange(shown = next, held = kept);
  };
  const point = is => { hover = is; tell(); };
  return {
    get shown() { return shown; },
    hover(is) {
      stop(timer);
      if (is === hover) return;
      if (is !== null && shown !== null) point(is);
      else timer = later(() => point(is), is === null ? GRACE : DWELL);
    },
    focus(is) { focus = is; tell(); },
    tap(is) {
      stop(timer);
      if (kept === is) hover = focus = kept = null; else { kept = is; if (hover !== null) hover = is; }
      tell();
    },
    release() { stop(timer); hover = focus = kept = null; tell(); },
    /** The view changed: a class that it no longer holds cannot be asked for. */
    keep(list) {
      const still = is => list.includes(is) ? is : null;
      [hover, focus, kept] = [hover, focus, kept].map(still);
      tell();
    }
  };
}

function buildPanel(line) {
  const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

  const btn = el('button', { type: 'button', id: 'viewInfoBtn', className: 'vi-btn', textContent: 'i' });
  btn.setAttribute('aria-label', 'About this view');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'viewInfoPanel');
  btn.setAttribute('aria-keyshortcuts', 'I');

  const panel = el('div', { id: 'viewInfoPanel', className: 'vi-panel', hidden: true });
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-labelledby', 'viewInfoTitle');

  const head = el('div', { className: 'vi-head' });
  const title = el('h2', { id: 'viewInfoTitle', className: 'vi-title' });
  const closeBtn = el('button', { type: 'button', id: 'viewInfoClose', className: 'vi-close', textContent: '×' });
  closeBtn.setAttribute('aria-label', 'Close');
  head.append(title, closeBtn);

  const summary = el('p', { id: 'viewInfoSummary', className: 'vi-summary' });
  // At the Milky Way the choice of stars stands open above the rows, with the number of stars.
  const starSlot = el('div', { id: 'starSets', className: 'star-sets', hidden: true });
  const rowsWrap = el('div', { className: 'vi-rows' });

  const rows = new Map();
  function addRow(key, label, { classId, glyph, action } = {}) {
    const row = el('div', { className: action ? 'vi-row vi-row-more' : 'vi-row', hidden: true });
    row.dataset.row = key;
    const button = el('button', { type: 'button', className: 'vi-row-btn' });
    if (classId) button.dataset.class = classId;
    else button.dataset.panel = key;
    if (action) {
      button.id = 'viewInfoMore';
      button.setAttribute('aria-haspopup', 'dialog');
    } else {
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-controls', 'viBody-' + key);
    }
    if (glyph) {
      const icon = el('span', { className: 'vi-glyph', innerHTML: `<svg viewBox="0 0 13 13" aria-hidden="true">${glyph}</svg>` });
      icon.setAttribute('aria-hidden', 'true');
      button.append(icon);
    }
    button.append(el('span', { textContent: label }));
    row.append(button);
    let body = null;
    if (!action) {
      body = el('div', { id: 'viBody-' + key, className: 'vi-row-body', hidden: true });
      row.append(body);
    }
    rowsWrap.append(row);
    const entry = { key, row, button, body, classId: classId ?? null, action: !!action };
    rows.set(key, entry);
    return entry;
  }

  for (const is of Object.keys(CLASSES)) {
    const entry = addRow(is, CLASS_TITLES[is], { classId: is, glyph: GLYPHS[is] });
    entry.text = el('p', { className: 'vi-class-text' });
    entry.body.append(entry.text);
  }


  const scaleRow = addRow('scale', 'What is not to scale');
  scaleRow.text = el('p', { className: 'vi-class-text' });
  scaleRow.body.append(scaleRow.text);

  const sourcesRow = addRow('sources', 'Sources and photographs');
  const photoLine = el('p', { className: 'vi-photo-credit', hidden: true });
  const sourceList = el('ul', { className: 'vi-sources' });
  const starsNote = el('p', { className: 'vi-stars-note', hidden: true });
  sourcesRow.body.append(photoLine, sourceList, starsNote);

  const moreRow = addRow('more', 'Read more', { action: true });

  panel.append(head, summary, starSlot, rowsWrap);
  const live = el('p', { className: 'pl-live' });
  live.setAttribute('role', 'status');
  line.replaceChildren(btn, panel, live);

  return { btn, panel, title, closeBtn, summary, rows, starSlot, photoLine, sourceList, starsNote, moreBtn: moreRow.button, live };
}

export function createProofLine(app, { onAsk, onTap, starSets, onReadMore, makeSwitch = createStarSetSwitch } = {}) {
  const line = app.querySelector('#proofLine');
  const ui = buildPanel(line);
  const events = new AbortController(), { signal } = events;
  const on = (target, names, act, options) => {
    if (!target) return;
    for (const name of names.split(' ')) target.addEventListener(name, act, { signal, ...options });
  };

  let proof = { stars: '', classes: [] }, view = { title: '', summary: '', changed: '', canReadMore: false, hasPhotos: false };
  let asked = null, panelOpen = false, openRow = null, shownByMode = false, isAway = false;
  let hasStarSwitch = false, said = '', lastSourcesKey = '', wasVisible = false;
  // Other stars chosen in the panel can start a flight. The panel then stays open, so that they can be compared.
  let choseHere = false, viewWaits = false, rule = '';
  const here = act => act && ((...given) => { choseHere = true; act(...given); });

  const starSwitch = starSets?.choose
    ? makeSwitch(ui.starSlot, here(starSets.choose), { fromSun: here(starSets.fromSun) })
    : null;

  const ownCardOpen = () => OWNED_CARDS.some(sel => {
    const node = document.querySelector(sel);
    // In the free flight a panel can be folded away. Then it says nothing, and this line speaks again.
    if (sel !== '#caseDrawer' && document.body.matches?.('.q-free:not(.q-card)')) return false;
    return !!(node && !node.hidden);
  });

  const ask = createAsk(is => {
    asked = is;
    document.body.classList.toggle('is-proving', is !== null);
    const mine = proof.classes.find(entry => entry.is === is);
    ui.live.textContent = mine ? wordsOf(mine).text : '';
    onAsk?.(is);
  });

  function setRow(next) {
    if (next && ui.rows.get(next)?.row.hidden) next = null;
    if (next === openRow && (!next || !CLASSES[next] || asked === next)) return;
    openRow = next;
    for (const [key, item] of ui.rows) {
      if (item.action) continue;
      const isOpen = key === openRow;
      item.row.classList.toggle('is-open', isOpen);
      item.button.setAttribute('aria-expanded', String(isOpen));
      item.body.hidden = !isOpen;
    }
    if (openRow && CLASSES[openRow]) {
      if (asked !== openRow) ask.tap(openRow);
    } else if (asked !== null) {
      ask.release();
    }
  }

  function closeStarDetails() {
    try { starSwitch?.close?.(); } catch {}
    const details = ui.starSlot.querySelector?.('details');
    if (details?.open) details.open = false;
  }

  function setOpen(next, { restoreFocus = false } = {}) {
    if (next && line.hidden) return false;
    if (next === panelOpen) return false;
    panelOpen = next;
    ui.panel.hidden = !panelOpen;
    line.classList.toggle('is-open', panelOpen);
    ui.btn.setAttribute('aria-expanded', String(panelOpen));
    if (!panelOpen) {
      setRow(null);
      closeStarDetails();
      // Closed on the way, the button goes too until the arrival.
      if (isAway) syncVisibility();
      if (restoreFocus && !line.hidden) ui.btn.focus?.({ preventScroll: true });
    } else {
      setRow(null);
    }
    return true;
  }

  function syncVisibility() {
    const bare = document.body.matches?.('.hud-hidden, .cinema-view') || app.matches?.('.practising');
    const visible = shownByMode && !bare && (isAway ? panelOpen && choseHere : proof.classes.length > 0) && !ownCardOpen();
    if (!visible && panelOpen) setOpen(false, { restoreFocus: false });
    else if (!visible && asked !== null) ask.release();
    line.hidden = !visible;
    line.classList.toggle('is-away', isAway);
    if (visible && !wasVisible) placePhoneButton();
    wasVisible = visible;
  }

  function writeSources() {
    const pages = [], labels = [];
    const seen = new Set();
    for (const entry of proof.classes) {
      for (const source of entry.from) {
        const key = source.url || source.label;
        if (seen.has(key)) continue;
        seen.add(key);
        if (source.url) pages.push(source);
        else if (source.label) labels.push(source.label);
      }
    }
    // Where the switch has no place, the number and the rule of the chosen stars stay.
    const starsExtra = hasStarSwitch ? '' : rule || proof.stars || '';
    const key = JSON.stringify([view.hasPhotos, pages, labels, starsExtra]);
    if (key === lastSourcesKey) return;
    lastSourcesKey = key;

    const hasAny = view.hasPhotos || pages.length > 0 || labels.length > 0 || !!starsExtra;
    const sourcesItem = ui.rows.get('sources');
    sourcesItem.row.hidden = !hasAny;
    if (!hasAny && openRow === 'sources') setRow(null);

    if (view.hasPhotos) {
      const link = Object.assign(document.createElement('a'), {
        href: PHOTO_URL, target: '_blank', rel: 'noopener noreferrer', textContent: PHOTO_CREDIT
      });
      const licence = Object.assign(document.createElement('a'), {
        href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener noreferrer', textContent: 'CC BY 4.0'
      });
      ui.photoLine.replaceChildren('Photographs: ', link, ', ', licence, ', changed for this view.');
      ui.photoLine.hidden = false;
    } else {
      ui.photoLine.replaceChildren();
      ui.photoLine.hidden = true;
    }

    const heldHref = ui.sourceList.contains?.(document.activeElement) ? document.activeElement?.href : null;
    const links = [];
    const items = [];
    for (const { label, url } of pages) {
      const li = document.createElement('li');
      const a = Object.assign(document.createElement('a'), {
        href: url, target: '_blank', rel: 'noopener noreferrer', textContent: label
      });
      links.push(a);
      li.append(a);
      items.push(li);
    }
    for (const label of labels) {
      const li = document.createElement('li');
      li.textContent = label;
      items.push(li);
    }
    if (heldHref) sourcesItem.button.focus?.({ preventScroll: true });
    ui.sourceList.replaceChildren(...items);
    if (heldHref) links.find(a => a.href === heldHref)?.focus?.({ preventScroll: true });

    ui.starsNote.textContent = starsExtra;
    ui.starsNote.hidden = !starsExtra;
  }

  function writeView() {
    const titleText = view.title || 'About this view';
    if (ui.title.textContent !== titleText) ui.title.textContent = titleText;
    const sumText = view.summary || '';
    if (ui.summary.textContent !== sumText) ui.summary.textContent = sumText;
    ui.summary.hidden = !sumText;
    const scaleItem = ui.rows.get('scale');
    if (scaleItem.text.textContent !== view.changed) scaleItem.text.textContent = view.changed;
    scaleItem.row.hidden = !view.changed;
    if (!view.changed && openRow === 'scale') setRow(null);
    const moreItem = ui.rows.get('more');
    moreItem.row.hidden = !view.canReadMore;
    writeSources();
  }

  function writeProof() {
    const classes = proof.classes.map(entry => entry.is);
    const held = document.activeElement;
    let lostFocus = false;
    for (const is of Object.keys(CLASSES)) {
      const item = ui.rows.get(is);
      const entry = proof.classes.find(one => one.is === is);
      item.row.hidden = !entry;
      if (entry) {
        const text = wordsOf(entry).text;
        if (item.text.textContent !== text) item.text.textContent = text;
      } else if (held && item.row.contains?.(held)) {
        lostFocus = true;
      }
    }
    ask.keep(classes);
    if (openRow && CLASSES[openRow] && !classes.includes(openRow)) setRow(null);
    writeSources();
    if (lostFocus && panelOpen) {
      const nextBtn = [...ui.rows.values()].find(item => !item.row.hidden)?.button ?? ui.closeBtn;
      nextBtn.focus?.({ preventScroll: true });
    }
  }

  on(ui.btn, 'click', () => {
    onTap?.();
    setOpen(!panelOpen, { restoreFocus: false });
  });
  on(ui.closeBtn, 'click', () => {
    onTap?.();
    setOpen(false, { restoreFocus: true });
  });
  for (const [key, item] of ui.rows) {
    on(item.button, 'click', () => {
      // On the way there is no picture to explain yet.
      if (isAway) return;
      onTap?.();
      if (item.action) {
        setRow(null);
        onReadMore?.(item.button);
      } else {
        setRow(openRow === key ? null : key);
      }
    });
  }

  // Whoever does something outside the panel starts the next flight there, and that one closes it.
  const elsewhere = ev => { if (!ui.panel.contains?.(ev.target)) choseHere = false; };
  on(window, 'pointerdown keydown', elsewhere, { capture: true });

  // These keys scroll the panel, choose in it or press what has the focus. They would fly the camera otherwise.
  on(ui.panel, 'keydown', ev => {
    if (/^(Arrow(Up|Down|Left|Right)|Page(Up|Down)|Home|End| )$/.test(ev.key)) ev.stopPropagation();
  });

  // Click into the empty picture closes the panel; dragging to orbit or look does not. In the free flight the panel stands beside the
  // picture and folds away at its edge (free-places.js), so a click there leaves it alone.
  const canvas = app.querySelector('#view');
  let down = null;
  on(canvas, 'pointerdown', ev => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    down = { x: ev.clientX ?? 0, y: ev.clientY ?? 0, dragged: false };
  });
  on(canvas, 'pointermove', ev => {
    if (down && Math.hypot((ev.clientX ?? 0) - down.x, (ev.clientY ?? 0) - down.y) >= 6) down.dragged = true;
  });
  on(canvas, 'click', () => {
    const dragged = down?.dragged;
    down = null;
    if (panelOpen && !dragged && !document.body.classList?.contains('q-free')) setOpen(false, { restoreFocus: false });
  });

  // On phones the button stands at the right edge above the lowest visible bar.
  function placePhoneButton() {
    if (typeof innerHeight !== 'number') return;
    let floor = innerHeight - 16;
    for (const sel of PHONE_BARS) {
      const node = document.querySelector(sel);
      if (!node || node.hidden || !node.offsetWidth) continue;
      const box = node.getBoundingClientRect?.();
      if (box && box.height > 0 && box.top > innerHeight * 0.3) floor = Math.min(floor, box.top - 10);
    }
    const bottom = Math.max(16, Math.ceil(innerHeight - floor)) + 'px';
    // On the app, because the credit of the photographs stands on the same edge.
    if (app.style.getPropertyValue('--vi-bottom') !== bottom) app.style.setProperty('--vi-bottom', bottom);
  }

  const barNodes = PHONE_BARS.map(sel => document.querySelector(sel)).filter(Boolean);
  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(placePhoneButton) : null;
  for (const node of barNodes) sizes?.observe(node);
  on(window, 'resize', placePhoneButton);

  // Hide the button whenever a card/drawer with its own "How we know" opens, or HUD hides / first flight runs.
  const quiet = typeof MutationObserver === 'function' ? new MutationObserver(() => {
    if (document.body.matches?.('.hud-hidden, .cinema-view') || app.matches?.('.practising')) {
      if (panelOpen) setOpen(false, { restoreFocus: false });
      else if (asked !== null) ask.release();
    }
    syncVisibility();
  }) : null;
  for (const node of [document.body, app]) quiet?.observe(node, { attributes: true, attributeFilter: ['class'] });
  for (const sel of OWNED_CARDS) {
    const card = document.querySelector(sel);
    if (card) quiet?.observe(card, { attributes: true, attributeFilter: ['hidden'] });
  }

  writeView();

  return {
    get asked() { return asked; },
    get open() { return panelOpen; },
    get available() { return !line.hidden; },
    /** Toggle the panel (used by the I key). Returns false when the button is not shown in this view. */
    toggle(fromKey = false) {
      if (line.hidden) return false;
      onTap?.();
      const next = !panelOpen;
      setOpen(next, { restoreFocus: true });
      if (next && fromKey) ui.btn.focus?.({ preventScroll: true });
      return true;
    },
    /** For Escape: closes the open panel (or any active class question). Returns whether anything closed. */
    release() {
      if (panelOpen) {
        const inside = !!ui.panel.contains?.(document.activeElement);
        setOpen(false, { restoreFocus: inside });
        return true;
      }
      const had = asked !== null;
      if (had) ask.release();
      return had;
    },
    /** View title, one short sentence (<= 15 words), "Read more" flag, and photograph presence. */
    setView(next = {}) {
      const merged = {
        title: next.title ?? '',
        summary: next.summary ?? '',
        changed: next.changed ?? '',
        canReadMore: !!next.canReadMore,
        hasPhotos: !!next.hasPhotos
      };
      if (merged.title === view.title && merged.summary === view.summary && merged.changed === view.changed &&
          merged.canReadMore === view.canReadMore && merged.hasPhotos === view.hasPhotos) return;
      view = merged;
      // The words of the old view stay until the arrival.
      if (isAway && panelOpen) viewWaits = true; else writeView();
    },
    /** Star-set switch state from the scene. Shown only at the Milky Way. */
    setStarSets(state) {
      const showSwitch = !!(state?.visible && !state?.short);
      if (state) starSwitch?.show({ ...state, visible: showSwitch, short: false });
      const before = rule;
      rule = state?.visible && state.short && state.status === 'ready' ? STAR_SETS[state.choice]?.short(state) ?? '' : '';
      if (rule !== before) writeSources();
      if (hasStarSwitch !== showSwitch) {
        hasStarSwitch = showSwitch;
        ui.starSlot.hidden = !showSwitch;
        writeSources();
      }
    },
    /** The answer for the picture as it is now. True if it is another one than before. */
    show(next) {
      const now = JSON.stringify(next);
      shownByMode = true;
      if (isAway) choseHere = false;
      isAway = false;
      if (viewWaits) { viewWaits = false; writeView(); }
      if (now === said) {
        syncVisibility();
        return false;
      }
      said = now;
      proof = next;
      writeProof();
      syncVisibility();
      return true;
    },
    /** A flight to another place begins: let go of any class dimming and close the panel, except after a choice of stars in it. */
    away() {
      isAway = true;
      said = '';
      if (!(choseHere && panelOpen)) setOpen(false, { restoreFocus: false });
      syncVisibility();
    },
    hide() {
      shownByMode = false;
      isAway = choseHere = false;
      said = '';
      setOpen(false, { restoreFocus: false });
      syncVisibility();
    },
    dispose() {
      events.abort();
      sizes?.disconnect();
      quiet?.disconnect();
      document.body.classList.remove('is-proving');
      line.classList.remove('is-open', 'is-away');
      line.hidden = true;
      line.replaceChildren();
    }
  };
}
