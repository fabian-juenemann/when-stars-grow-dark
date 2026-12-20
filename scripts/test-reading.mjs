// Small, offline checks of the reading controller. The browser suite still
// owns native modal behaviour, focus trapping and visible layout.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createReading } from '../src/reading.js';
import { skyReading } from '../src/sky-reading.js';
import { studyReading } from '../src/study-reading.js';

function fixture(t) {
  const previous = globalThis.document;
  t.after(() => { globalThis.document = previous; });
  const nodes = [], links = [];
  class Element extends EventTarget {
    constructor(tag) {
      super();
      this.tag = tag;
      this.children = [];
      this.attrs = {};
      this.open = false;
      nodes.push(this);
    }
    setAttribute(name, value) { this.attrs[name] = value; }
    get isConnected() { return this === document.body || Boolean(this.parent?.isConnected); }
    append(...items) {
      for (const item of items) item.parent = this;
      this.children.push(...items);
    }
    replaceChildren(...items) {
      for (const old of this.children) old.parent = null;
      this.children.length = 0;
      this.append(...items);
    }
    focus() { document.activeElement = this; }
    showModal() { assert.ok(this.isConnected && !this.open); this.open = true; }
    close() { this.open = false; }
    click() {
      if (this.tag === 'a') links.push(this);
      this.dispatchEvent(new Event('click'));
    }
    getBoundingClientRect() { return this.bounds; }
  }
  globalThis.document = { body: new Element('body'), createElement: tag => new Element(tag) };
  const opener = new Element('button');
  document.body.append(opener);
  opener.focus();
  return { opener, links, get: id => nodes.find(item => item.id === id && item.isConnected) };
}

test('Creation, empty readings and repeated closes need no DOM', () => {
  const panel = createReading();
  panel.close();
  assert.equal(panel.open(null, null), false);
  assert.equal(panel.open(null, { title: 'Venus', intro: ' ' }), false);
  assert.equal(panel.isOpen(), false);
});

test('Real sky and study data reset scroll, disclosures and references on reopening', t => {
  const { opener, get } = fixture(t);
  const panel = createReading();
  const sun = skyReading('sun');
  assert.ok(panel.open(opener, { title: 'The Sun', ...sun }));
  assert.equal(document.activeElement, get('readingClose'));
  assert.equal(get('readingIntro').textContent, sun.intro);
  assert.equal(get('readingFieldNotes'), undefined);
  const sections = get('readingSections');
  assert.equal(sections.children.length, sun.sections.length + 1);
  const first = sections.children[0];
  assert.equal(first.open, false);
  assert.equal(first.children[0].textContent, sun.sections[0].heading);
  first.open = true;
  get('readingBody').scrollTop = 90;
  get('readingClose').click();
  assert.equal(document.activeElement, opener);
  const star = studyReading({ source_id: '42', event_sign: 'dip', headlineMetric: '12%' });
  panel.open(opener, { title: 'A star', ...star });
  // A queued close event from a former opening must not steal focus.
  get('readingDialog').dispatchEvent(new Event('close'));
  assert.equal(document.activeElement, get('readingClose'));
  assert.equal(first.isConnected, false);
  assert.equal(get('readingIntro').textContent, star.intro);
  assert.equal(get('readingBody').scrollTop, 0);
  assert.ok(sections.children.every(section => !section.open));
  assert.equal(get('readingSources').children[1].children.length, star.sources.length);
});

test('Source addresses are dormant, HTTPS only and omit referrer and opener', t => {
  const { opener, get, links } = fixture(t);
  const panel = createReading();
  const sources = ['http://example.org/', 'javascript:void(0)', '/relative', 'https://x@example.org/',
    'https://example.org/observation'].map(url => ({ label: 'Reference', url }));
  panel.open(opener, { title: '<i>Text only</i>', intro: 'Short reading', sources });
  assert.equal(get('readingTitle').textContent, '<i>Text only</i>');
  const list = get('readingSources').children[1];
  assert.equal(list.children.length, 1);
  assert.equal(links.length, 0);
  list.children[0].children[0].click();
  assert.equal(links[0].href, sources.at(-1).url);
  assert.equal(links[0].target, '_blank');
  assert.equal(links[0].rel, 'noopener noreferrer');
  assert.equal(links[0].referrerPolicy, 'no-referrer');
});

test('Field notes preserve the parent reading and Escape returns to the opener once', t => {
  const { opener, get } = fixture(t);
  let target;
  const panel = createReading({ onFieldNotes(button) { target = button; } });
  panel.open(opener, { title: 'Venus', ...skyReading('venus') });
  const page = get('readingBody'), sources = get('readingSources');
  page.bounds = { top: 50, bottom: 220 };
  sources.bounds = { top: 170, bottom: 470 };
  sources.open = true;
  sources.dispatchEvent(new Event('toggle'));
  assert.equal(page.scrollTop, 120);
  get('readingFieldNotes').click();
  assert.equal(target, get('readingFieldNotes'));
  target.focus();
  const escape = repeat => Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape', repeat });
  const dialog = get('readingDialog');
  dialog.dispatchEvent(escape(true));
  assert.ok(panel.isOpen() && sources.open);
  assert.equal(page.scrollTop, 120);
  assert.equal(dialog.dispatchEvent(escape(false)), false);
  assert.equal(panel.isOpen(), false);
  assert.equal(document.activeElement, opener);
  panel.close();
});

test('A dismissed object button leaves focus on the active mode after a native close', t => {
  const { opener, get } = fixture(t);
  const mode = document.createElement('button');
  document.body.append(mode);
  document.querySelector = query => query.includes('.mode-btn') ? mode : null;
  const panel = createReading();
  panel.open(opener, { title: 'Neptune', ...skyReading('neptune') });
  opener.parent = null;
  const dialog = get('readingDialog');
  dialog.close();
  document.body.focus();
  dialog.dispatchEvent(new Event('close'));
  assert.equal(document.activeElement, mode);
});
