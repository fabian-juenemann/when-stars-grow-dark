// The sky and study readings both supply plain text and optional references.
function node(tag, id, text) {
  const el = document.createElement(tag);
  if (id) el.id = id;
  if (text) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  return el;
}

const plain = value => typeof value === 'string' ? value.trim() : '';

function sourceButton(source) {
  const label = plain(source?.label);
  if (!label || !plain(source.url)) return null;
  let url;
  try { url = new URL(source.url); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password) return null;

  const button = node('button');
  button.append(node('span', '', label), node('small', '', url.hostname));
  button.setAttribute('aria-label', label + ' at ' + url.hostname + ' (opens in a new tab)');
  // Keep the address out of the DOM until the reader chooses a reference.
  button.addEventListener('click', () => {
    const link = node('a');
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.referrerPolicy = 'no-referrer';
    link.click();
  });
  return button;
}

function buildReading(onFieldNotes) {
  const dialog = node('dialog', 'readingDialog');
  dialog.setAttribute('aria-labelledby', 'readingLabel readingTitle');
  dialog.setAttribute('aria-describedby', 'readingIntro');
  const head = node('header');
  const dismiss = node('button', 'readingClose', '×');
  dismiss.setAttribute('aria-label', 'Close reading');
  dismiss.autofocus = true;
  head.append(node('span', 'readingLabel', 'How we know'), dismiss);

  const body = node('article', 'readingBody');
  body.setAttribute('aria-labelledby', 'readingTitle');
  body.tabIndex = 0;
  const title = node('h2', 'readingTitle');
  const intro = node('p', 'readingIntro');
  const sections = node('div', 'readingSections');
  body.append(title, intro, sections);
  dialog.append(head, body);
  if (typeof onFieldNotes === 'function') {
    const notes = node('button', 'readingFieldNotes');
    notes.append(node('span', '', 'Field notes'),
      node('small', 'readingNotesHint', 'Landmarks, images and ideas'));
    notes.setAttribute('aria-label', 'Field notes');
    notes.setAttribute('aria-describedby', 'readingNotesHint');
    notes.setAttribute('aria-haspopup', 'dialog');
    // The second modal owns focus until it returns to this same button.
    notes.addEventListener('click', () => onFieldNotes(notes));
    dialog.append(notes);
  }
  document.body.append(dialog);
  let origin;
  const kept = new WeakSet();

  function disclosure(heading, content, id) {
    const details = node('details', id);
    details.append(node('summary', '', heading), content);
    details.addEventListener('toggle', () => {
      // Opened again by a refresh, not by the reader.
      if (kept.delete(details)) return;
      if (!details.open || !details.isConnected || !dialog.open) return;
      // Reveal a newly opened paragraph at the fold. A long reference list
      // should start at its heading, with the remaining links below it.
      const box = details.getBoundingClientRect();
      const view = body.getBoundingClientRect();
      const top = box.top - view.top;
      const bottom = box.bottom - view.bottom;
      if (top < 0 || bottom > 0) body.scrollTop += Math.min(top, Math.max(0, bottom));
    });
    return details;
  }

  function disclosures(data) {
    const rows = [];
    for (const section of Array.isArray(data.sections) ? data.sections : []) {
      const heading = plain(section?.heading);
      const text = plain(section?.text);
      if (heading && text) rows.push(disclosure(heading, node('p', '', text)));
    }
    if (Array.isArray(data.sources)) {
      const links = data.sources.map(sourceButton).filter(Boolean);
      if (links.length) {
        const list = node('ul');
        for (const link of links) {
          const item = node('li');
          item.append(link);
          list.append(item);
        }
        rows.push(disclosure(links.length === 1 ? 'Source' : 'Sources', list, 'readingSources'));
      }
    }
    return rows;
  }

  function open(opener, data) {
    if (!dialog.open) origin = opener || document.activeElement;
    title.textContent = plain(data.title);
    intro.textContent = plain(data.intro);
    const rows = [];
    if(data.offer){
      const action=node('button',data.offer.id,data.offer.label);
      action.className='reading-action';
      action.setAttribute('aria-haspopup','dialog');
      const openStudy=data.offer.open;
      action.addEventListener('click',()=>openStudy(action));
      rows.push(action);
    }
    sections.replaceChildren(...rows, ...disclosures(data));
    if (!dialog.open) dialog.showModal();
    body.scrollTop = 0;
    dismiss.focus({ preventScroll: true });
  }

  // The facts behind an open reading have changed. The button above the paragraphs stays, because another
  // dialog may return to it. Open paragraphs, the place on the page and the focus stay as well. The focus goes to the
  // close button only if its heading is gone.
  function refresh(data) {
    const old = [...sections.children].filter(row => row.tagName === 'DETAILS');
    const wide = old.filter(row => row.open).map(row => row.firstElementChild.textContent);
    const active = document.activeElement, inside = old.some(row => row.contains(active)), top = body.scrollTop;
    const heading = old.some(row => row.firstElementChild === active) && active.textContent;
    intro.textContent = plain(data.intro);
    const rows = disclosures(data);
    for (const row of rows) if (wide.includes(row.firstElementChild.textContent)) { kept.add(row); row.open = true; }
    for (const row of old) row.remove();
    sections.append(...rows);
    body.scrollTop = top;
    const again = rows.find(row => row.firstElementChild.textContent === heading)?.firstElementChild;
    if (inside) (again ?? dismiss).focus({ preventScroll: true });
  }

  function restoreFocus() {
    if (dialog.open || !origin) return;
    const opener = origin;
    origin = null;
    if (opener.isConnected) opener.focus({ preventScroll: true });
    // A moving object can lose its on-screen button while the reading is open.
    // Never take focus from a different modal or a newly selected control.
    if (document.activeElement === document.body && !document.querySelector('dialog[open]')) {
      const fallback = document.querySelector(
        'body.cinema-view #btnLeaveCinema, body.hud-hidden:not(.cinema-view) #btnShowHud, ' +
        'body.q-free:not(.cinema-view,.hud-hidden) #qMore, body:not(.q-free,.cinema-view,.hud-hidden) .mode-btn[aria-pressed="true"]');
      (fallback || document.getElementById('view'))?.focus({ preventScroll: true });
    }
  }

  function close() {
    if (!dialog.open) return;
    dialog.close();
    restoreFocus();
  }

  dismiss.addEventListener('click', close);
  dialog.addEventListener('close', restoreFocus);
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      if (!event.repeat) close();
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) close();
  });
  return { open, refresh, close, isOpen: () => dialog.open };
}

// No new elements, listeners or source requests during the film or rehearsal.
export function createReading({ onFieldNotes } = {}) {
  let reader;
  return {
    open(opener, data) {
      if (!plain(data?.title) || !plain(data.intro)) return false;
      reader ??= buildReading(onFieldNotes);
      reader.open(opener, data);
      return true;
    },
    refresh(data) { reader?.refresh(data); },
    close() { reader?.close(); },
    isOpen() { return reader?.isOpen() ?? false; }
  };
}
