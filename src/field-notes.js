// Optional reading, separate from the film catalogue and its camera.
import { attempt } from './optional-asset.js';
import { fieldTopics } from './field-topics.js';

const collections = [
  { key: 'landmarks', title: 'Landmarks', single: 'Landmark' },
  { key: 'images', title: 'Images', single: 'Image' },
  { key: 'ideas', title: 'Findings and ideas', single: 'Finding or idea' }
];
const evidence = {
  observation: ['Observation', 'An instrument recorded the signal. Colours in an image can represent light outside the visible range.'],
  reconstruction: ['Reconstruction', 'Researchers used measurements and a model to infer what the observations represent.'],
  hypothesis: ['Hypothesis', 'A proposed explanation still needs testing against further evidence.']
};
const normalise = value => String(value).normalize('NFKD').toLowerCase()
  .replace(/['\u2019]s\b/g, '').replace(/[\p{M}'\u2019]/gu, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  .replace(/\bmessier *(?=\d)/g, 'm').replace(/\b(m|ngc|ic|hh|frb) +(?=\d)/g, '$1');

function element(tag, cls, value) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (value != null) el.textContent = value;
  if (tag === 'button') el.type = 'button';
  return el;
}

function button(cls, label, action) {
  const el = element('button', cls, label);
  el.addEventListener('click', action);
  return el;
}

// Keep external addresses out of the document until a reader chooses a source.
function sourceButton(label, address) {
  if (!address) return null;
  let url;
  try { url = new URL(address); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  const link = button('field-source', label, () => {
    const anchor = document.createElement('a');
    anchor.href = url.href;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.referrerPolicy = 'no-referrer';
    anchor.click();
  });
  link.title = url.hostname + ' (opens in a new tab)';
  link.setAttribute('aria-label', label + ' at ' + link.title);
  return link;
}

// The export supplies the public file name at build time. An unbundled
// preview reads the existing source collection directly.
export function fieldNoteFile(key) {
  if (key === 'ideas') return typeof __FIELD_IDEAS_FILE__ === 'string'
    ? __FIELD_IDEAS_FILE__ : 'research-discoveries.json';
  return 'research-' + key + '.json';
}

// Keep the supplied ranks and the original row objects, including coordinates.
async function loadCollection(collection) {
  return attempt(async signal => {
    const response = await fetch('./' + fieldNoteFile(collection.key), {
      mode: 'same-origin', redirect: 'error', signal
    });
    if (!response.ok) throw new Error('Field notes unavailable');
    return indexFieldNotes(collection.key, await response.json());
  }, { ms: 30000 });
}

export function indexFieldNotes(key, rows) {
  const collection = collections.find(group => group.key === key);
  if (!collection || !Array.isArray(rows) || rows.length !== 100) throw new Error('Incomplete collection');
  const entries = rows.map((row, i) => {
    if (row.rank !== i + 1 || !row.title || !Object.hasOwn(evidence, row.type)) {
      throw new Error('Invalid entry');
    }
    // A suggested comparison in starLink is not the subject of this entry.
    const terms = normalise([row.title, row.region, row.facility, row.year, row.hook, row.detail,
      row.type, row.credit, row.band, row.anchor, collection.title].join(' '));
    const topics = fieldTopics().filter(topic => topic[key].includes(row.rank));
    return { row, collection, terms: ' ' + terms + ' ', topics };
  });
  return function search(query = '', type = 'all') {
    const rank = query.match(/^\s*#(\d+)\b/);
    const q = normalise(rank ? query.slice(rank[0].length) : query);
    let topic = q && fieldTopics().find(t => t.terms.includes(q));
    if (!topic && q.length >= 4) {
      const prefix = fieldTopics().filter(t => t.terms.some(term => term.startsWith(q)));
      if (prefix.length === 1) topic = prefix[0];
    }
    // Keep short names and catalogue numbers intact. Io must not match 'observation'.
    const words = q && !topic ? q.split(' ').map(word =>
      ' ' + word + (word.length < 4 || /\d/.test(word) ? ' ' : '')) : [];
    return entries.filter(item => (!rank || item.row.rank === Number(rank[1])) &&
      (type === 'all' || type === item.row.type) &&
      (topic ? item.topics.includes(topic) : words.every(word => item.terms.includes(word))));
  };
}

function entryButton(item) {
  const { row, collection } = item;
  const el = element('button', 'field-entry');
  el.dataset.rank = row.rank;
  el.dataset.list = collection.key;
  el.setAttribute('role', 'option');
  el.setAttribute('aria-selected', 'false');
  el.tabIndex = -1;
  el.append(element('span', 'field-rank', String(row.rank).padStart(2, '0')),
    element('strong', '', row.title),
    element('small', '', row.region + ' · ' + evidence[row.type][0]));
  return el;
}

function provenance(row, landmark) {
  const box = element('details', 'field-evidence');
  box.append(element('summary', '', 'Evidence, credit and rights'),
    element('p', '', evidence[row.type][1]));
  if (landmark) {
    box.append(element('h4', '', row.positionKind === 'field' ? 'Sky field' : 'Object direction'),
      element('p', '', row.anchor));
    if (Number.isFinite(row.raDeg) && Number.isFinite(row.decDeg)) {
      box.append(element('p', 'field-coordinates',
        'Right ascension ' + row.raDeg + '° · Declination ' + row.decDeg + '°'));
    }
    const position = sourceButton('Coordinate source', row.positionSource);
    if (position) box.append(position);
  }
  box.append(element('h4', '', 'Credit'), element('p', '', row.credit),
    element('h4', '', 'Use and permissions'), element('p', '', row.use));
  const rights = sourceButton('Rights and licence', row.rightsUrl);
  if (rights) box.append(rights);
  return box;
}

function buildDialog({ onDirection, onStars }) {
  const dialog = element('dialog', 'destinations');
  dialog.id = 'fieldNotes';
  dialog.setAttribute('aria-labelledby', 'fieldTitle');
  // Only fixed interface markup is parsed. All catalogue strings use textContent.
  dialog.innerHTML = `
    <header class="dest-header">
      <button type="button" class="field-back">Back to list</button>
      <h2 id="fieldTitle">Field notes</h2>
      <span class="field-status" role="status" aria-atomic="true"></span>
      <button type="button" id="closeFieldNotes" aria-label="Close field notes" autofocus>&times;</button>
    </header>
    <div class="field-tools">
      <label class="dest-find">
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="8" cy="8" r="5.6"/><path d="M12.5 12.5L18 18"/></svg>
        <input id="fieldSearch" type="search" aria-label="Search field notes" aria-controls="fieldResults"
          placeholder="Search notes" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go">
      </label>
      <select id="fieldType" aria-label="Filter by type of evidence" aria-controls="fieldResults">
        <option value="all">All types</option>
      </select>
    </div>
    <div class="field-picks">
      <div class="field-collections" role="group" aria-label="Collections"></div>
      <div class="field-topics" role="group" aria-label="Browse by topic">
        <select id="fieldTopic" aria-label="Topic" aria-controls="fieldResults">
          <option value="">All topics</option>
        </select>
        <button type="button" class="field-clear" hidden>Clear topic</button>
        <div class="field-shortcuts"></div>
      </div>
    </div>
    <div class="field-warning" role="status" hidden></div>
    <div class="field-content">
      <div id="fieldResults" role="listbox" aria-label="Field notes by original rank"></div>
      <div class="field-empty" hidden></div>
      <article id="fieldReading" aria-labelledby="fieldReadingTitle" tabindex="-1" hidden></article>
    </div>`;
  document.body.append(dialog);
  const $ = sel => dialog.querySelector(sel);
  const input = $('#fieldSearch'), type = $('#fieldType'), tabs = $('.field-collections');
  const list = $('#fieldResults'), reading = $('#fieldReading'), status = $('.field-status');
  const warning = $('.field-warning'), empty = $('.field-empty');
  const cache = new Map();
  const chooser = $('#fieldTopic'), clearTopic = $('.field-clear'), shortcuts = $('.field-shortcuts');
  const topics = fieldTopics(), totals = new Map();
  let activeTopic = null;
  let origin, collection = 'all', current = null, visible = [], loading, listOffset = 0;

  function close() {
    if (!dialog.open) return;
    dialog.close();
    restoreFocus();
  }

  function restoreFocus() {
    if (dialog.open) return;
    const opener = origin;
    origin = null;
    if (opener?.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
  }

  function step(delta) {
    const pos = visible.indexOf(current);
    if (pos < 0 || visible.length < 2) return;
    const next = visible[(pos + delta + visible.length) % visible.length];
    select(next, true);
    next.el.scrollIntoView({ block: 'nearest' });
  }

  function pager() {
    const bar = element('div', 'field-pager');
    const previous = button('', '‹', () => step(-1));
    previous.setAttribute('aria-label', 'Previous note');
    const next = button('', '›', () => step(1));
    next.setAttribute('aria-label', 'Next note');
    const pos = (visible.indexOf(current) + 1) + ' of ' + visible.length;
    bar.append(previous, element('span', '', activeTopic ? activeTopic.name + ' · ' + pos : pos), next);
    return bar;
  }

  function browseRelated(t, item) {
    collection = type.value = 'all';
    input.value = '';
    activeTopic = t;
    filter(item);
    item.el.focus();
    item.el.scrollIntoView({ block: 'nearest' });
  }

  function closestTopics(item) {
    // Prefer a small shared subject such as quasars to a broad one such as galaxies.
    return item.topics.filter(t => t !== activeTopic && totals.get(t) > 1)
      .sort((a, b) => totals.get(a) - totals.get(b)).slice(0, 2);
  }

  function related(item) {
    const links = element('div', 'field-related');
    for (const t of closestTopics(item)) {
      const count = totals.get(t);
      const link = button('', t.name + ' · ' + count, () => browseRelated(t, item));
      link.dataset.topic = t.id;
      link.setAttribute('aria-label', 'Show all ' + count + ' notes on ' + t.name);
      link.setAttribute('aria-controls', list.id);
      links.append(link);
    }
    return links;
  }

  function showReading(item) {
    const { row, collection: group } = item;
    const landmark = group.key === 'landmarks';
    const heading = element('h3', '', row.title);
    heading.id = 'fieldReadingTitle';
    const meta = element('div', 'field-meta');
    meta.append(element('span', '', group.single + ' ' + row.rank),
      element('span', 'field-kind', evidence[row.type][0]));
    reading.dataset.type = row.type;
    reading.replaceChildren();
    if (visible.length > 1) reading.append(pager());
    reading.append(meta, heading,
      element('p', 'field-byline', [row.region, row.facility, row.year].join(' · ')));
    if (row.band) reading.append(element('p', 'field-band', row.band));
    reading.append(related(item), element('p', 'field-hook', row.hook));
    if (row.detail) reading.append(element('p', 'field-detail', row.detail));
    const actions = element('div', 'field-actions');
    if (landmark && typeof onDirection === 'function' &&
        Number.isFinite(row.raDeg) && row.raDeg >= 0 && row.raDeg < 360 &&
        Number.isFinite(row.decDeg) && Math.abs(row.decDeg) <= 90) {
      const direction = button('field-direction', 'Look in this direction', () => {
        close();
        onDirection(row);
      });
      direction.setAttribute('aria-describedby', 'fieldDirectionNote');
      actions.append(direction);
    }
    const source = sourceButton(group.key === 'images' ? 'View original image' : 'Open source', row.source);
    if (source) actions.append(source);
    reading.append(actions);
    if (actions.querySelector('.field-direction')) {
      const note = element('p', 'field-direction-note', 'This marks a direction on the sky without assigning a distance.');
      note.id = 'fieldDirectionNote';
      reading.append(note);
    }
    if (row.starLink) {
      const connection = element('div', 'field-connection');
      connection.append(element('p', '', row.starLink));
      if (typeof onStars === 'function') {
        connection.append(button('field-stars', 'Browse stars', () => {
          close();
          onStars();
        }));
      }
      reading.append(connection);
    }
    reading.append(provenance(row, landmark));
    reading.scrollTop = 0;
  }

  function select(item, read = false) {
    if (!item) return;
    if (item !== current) {
      if (current) {
        current.el.tabIndex = -1;
        current.el.setAttribute('aria-selected', 'false');
      }
      current = item;
      item.el.tabIndex = 0;
      item.el.setAttribute('aria-selected', 'true');
      showReading(item);
    }
    if (read) {
      listOffset = list.scrollTop;
      dialog.setAttribute('data-reading', '');
      reading.focus({ preventScroll: true });
    } else {
      dialog.removeAttribute('data-reading');
    }
  }

  function chooseTopic(topic) {
    activeTopic = topic;
    filter();
    chooser.focus({ preventScroll: true });
  }

  function showTopics(counts) {
    const all = element('option', '', 'All topics');
    all.value = '';
    chooser.replaceChildren(all);
    let group;
    for (const topic of topics) {
      const count = counts.get(topic) || 0;
      if (!count && topic !== activeTopic) continue;
      if (group?.label !== topic.group) {
        group = element('optgroup');
        group.label = topic.group;
        chooser.append(group);
      }
      const option = element('option', '', topic.name + ' (' + count + ')');
      option.value = topic.id;
      group.append(option);
    }
    chooser.value = activeTopic?.id || '';
    chooser.disabled = !counts.size && !activeTopic;
    clearTopic.hidden = !activeTopic;
    shortcuts.replaceChildren();
    if (activeTopic) return;
    // A pin can open a single #rank. Its shortcuts should lead out of that one result.
    if (input.value.trim() && visible.length === 1) {
      const item = visible[0];
      const t = closestTopics(item)[0];
      if (t) {
        const more = button('', t.name + ' · ' + totals.get(t) + ' ›', () => browseRelated(t, item));
        more.setAttribute('aria-label', 'Show all ' + totals.get(t) + ' notes on ' + t.name);
        more.dataset.topic = t.id;
        more.setAttribute('aria-controls', list.id);
        shortcuts.append(more);
      }
      return;
    }
    for (const id of ['quasars', 'black-holes', 'nebulae', 'galaxies', 'stars', 'planets']) {
      const topic = topics.find(t => t.id === id);
      if (!counts.has(topic)) continue;
      const chip = button('', topic.name, () => chooseTopic(topic));
      chip.dataset.topic = id;
      chip.setAttribute('aria-controls', list.id);
      shortcuts.append(chip);
      if (shortcuts.childElementCount === 4) break;
    }
  }

  function filter(preferred) {
    for (const tab of tabs.children) {
      const key = tab.dataset.collection;
      tab.setAttribute('aria-pressed', String(key === collection));
      tab.disabled = !!activeTopic && key !== 'all' && !activeTopic[key].length;
    }
    if (loading && !cache.size) return;
    const fragment = document.createDocumentFragment();
    const counts = new Map();
    visible = [];
    for (const group of collections) {
      if (collection !== 'all' && collection !== group.key) continue;
      const block = element('div', 'field-group');
      block.setAttribute('role', 'group');
      block.setAttribute('aria-label', group.title);
      const label = element('h3', '', group.title);
      label.setAttribute('aria-hidden', 'true');
      block.append(label);
      const search = cache.get(group.key);
      if (!search) continue;
      for (const item of search(input.value, type.value)) {
        for (const t of item.topics) counts.set(t, (counts.get(t) || 0) + 1);
        if (activeTopic && !item.topics.includes(activeTopic)) continue;
        item.el ??= entryButton(item);
        block.append(item.el);
        visible.push(item);
      }
      if (block.childElementCount > 1) fragment.append(block);
    }
    showTopics(counts);
    list.replaceChildren(fragment);
    list.scrollTop = 0;
    list.hidden = reading.hidden = !visible.length;
    empty.hidden = !!visible.length;
    const count = visible.length;
    status.textContent = count + (count === 1 ? ' entry' : ' entries');
    if (count) {
      const target = preferred && visible.includes(preferred) ? preferred : visible[0];
      if (target === current) showReading(target);
      select(target);
    } else {
      const unavailable = !cache.size || (collection !== 'all' && !cache.has(collection));
      empty.replaceChildren(element('p', '', unavailable ? 'This collection is unavailable.' : 'No field notes match these filters.'));
      if (cache.size) empty.append(button('field-reset', 'Show all notes', () => {
        input.value = '';
        activeTopic = null;
        type.value = collection = 'all';
        filter();
        input.focus();
      }));
    }
  }

  async function load() {
    if (loading) return loading;
    const missing = collections.filter(group => !cache.has(group.key));
    if (!missing.length) {
      filter();
      return;
    }
    status.textContent = 'Loading';
    warning.hidden = true;
    list.setAttribute('aria-busy', 'true');
    loading = Promise.allSettled(missing.map(loadCollection)).then(results => {
      loading = null;
      const failures = [];
      results.forEach((result, i) => {
        if (result.status === 'fulfilled') cache.set(missing[i].key, result.value);
        else failures.push(missing[i].title);
      });
      totals.clear();
      for (const search of cache.values()) {
        for (const item of search()) {
          for (const t of item.topics) totals.set(t, (totals.get(t) || 0) + 1);
        }
      }
      list.removeAttribute('aria-busy');
      if (!dialog.open) return;
      if (failures.length) {
        warning.replaceChildren(element('span', '', 'Could not load ' + failures.join(', ') + '.'),
          button('field-retry', 'Retry', load));
        warning.hidden = false;
      }
      filter();
    });
    return loading;
  }

  for (const [value, [title]] of Object.entries(evidence)) {
    const option = element('option', '', title);
    option.value = value;
    type.append(option);
  }
  for (const group of [{ key: 'all', title: 'All' }, ...collections]) {
    const tab = button('', group.title, () => {
      collection = group.key;
      filter();
    });
    tab.dataset.collection = group.key;
    tab.setAttribute('aria-controls', list.id);
    tabs.append(tab);
  }
  chooser.addEventListener('change', () => chooseTopic(topics.find(t => t.id === chooser.value) || null));
  clearTopic.addEventListener('click', () => chooseTopic(null));
  input.addEventListener('input', () => filter());
  type.addEventListener('change', () => filter());
  reading.addEventListener('keydown', event => {
    if (event.target !== reading || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  input.addEventListener('keydown', event => {
    if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === 'Enter' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (event.key === 'Enter') select(visible[0], true);
      else visible[0]?.el.focus();
    }
  });
  list.addEventListener('click', event => {
    const entry = event.target.closest('.field-entry');
    if (entry) select(visible.find(item => item.el === entry), true);
  });
  list.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const pos = visible.indexOf(current);
    const next = { ArrowUp: pos - 1, ArrowDown: pos + 1, Home: 0, End: visible.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (next < 0) input.focus();
    else if (visible[next]) {
      select(visible[next]);
      current.el.focus();
    }
  });
  $('.field-back').addEventListener('click', () => {
    dialog.removeAttribute('data-reading');
    list.scrollTop = listOffset;
    current?.el.focus({ preventScroll: true });
    current?.el.scrollIntoView({ block: 'nearest' });
  });
  $('#closeFieldNotes').addEventListener('click', close);
  dialog.addEventListener('close', restoreFocus);
  dialog.addEventListener('keydown', event => {
    // Field notes can sit above another native dialog. Its shortcuts stay idle.
    event.stopPropagation();
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      close();
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close();
  });

  const viewport = window.visualViewport;
  function fitViewport() {
    const keyboard = viewport.scale === 1 && window.innerHeight - viewport.height > 80;
    dialog.toggleAttribute('data-keyboard', keyboard);
    if (keyboard) {
      dialog.style.setProperty('--field-top', Math.round(viewport.offsetTop) + 'px');
      dialog.style.setProperty('--field-height', Math.floor(viewport.height) + 'px');
    }
  }
  dialog.addEventListener('close', () => {
    if (!viewport || dialog.open) return;
    viewport.removeEventListener('resize', fitViewport);
    viewport.removeEventListener('scroll', fitViewport);
  });

  function open(opener = document.activeElement, options = {}) {
    if (!dialog.open) origin = opener;
    collection = collections.some(group => group.key === options.collection) ? options.collection : 'all';
    activeTopic = null;
    input.value = options.query || '';
    type.value = 'all';
    dialog.removeAttribute('data-reading');
    dialog.scrollTop = reading.scrollTop = 0;
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab.dataset.collection === collection));
    if (!dialog.open) dialog.showModal();
    if (viewport) {
      fitViewport();
      viewport.addEventListener('resize', fitViewport);
      viewport.addEventListener('scroll', fitViewport);
    }
    if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
    return load();
  }
  return { open, close };
}

export function createFieldNotes(options = {}) {
  let panel;
  return {
    open(opener, selection) {
      panel ??= buildDialog(options);
      return panel.open(opener, selection);
    },
    close() { panel?.close(); }
  };
}
