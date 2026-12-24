// Small, offline checks of the reading controller. The browser suite still
// owns native modal behaviour, focus trapping and visible layout.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createReading } from '../src/reading.js';
import { createEvidence } from '../src/evidence.js';
import { ensureProximaClimate, setProximaClimateLoader, setProximaView, stepProximaClimate } from '../src/proxima-climate.js';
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
      this.dataset = {};
      this.open = false;
      nodes.push(this);
    }
    get tagName() { return this.tag.toUpperCase(); }
    get firstElementChild() { return this.children[0]; }
    setAttribute(name, value) { this.attrs[name] = value; }
    get isConnected() { return this === document.body || Boolean(this.parent?.isConnected); }
    append(...items) {
      for (const item of items) item.parent = this;
      this.children.push(...items);
    }
    remove() {
      if (!this.parent) return;
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = null;
    }
    contains(other) { for (let e = other; e; e = e.parent) if (e === this) return true; return false; }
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

test('An open reading of Proxima b follows the planet on screen', async t => {
  t.mock.method(console, 'warn', () => {});
  setProximaClimateLoader(async () => { throw Error('offline'); });
  await ensureProximaClimate(); // The two climates have failed, the rock needs no file.
  const { get } = fixture(t);
  document.getElementById = id => {
    if (!get(id)) document.body.append(Object.assign(document.createElement('button'), { id }));
    return get(id);
  };
  let focus = 'pb';
  const evidence = createEvidence({ resolveLc: () => null, renderModel() {}, caseInfo: () => ({ alpha: { key: focus, name: 'World' } }) });
  evidence.setCase({ isAlphaCen: true, publicId: 'Alpha Centauri' }, false, true);
  const first = () => get('readingSections').children[0];
  t.after(() => setProximaClimateLoader(null));
  get('readCase').click();
  assert.match(get('readingIntro').textContent, /plain sphere stands in/);
  const old = first();
  evidence.renewProxima();
  assert.equal(first(), old, 'nothing has changed, so nothing is written again');
  setProximaView('rock'); stepProximaClimate(5);
  evidence.renewProxima();
  assert.match(get('readingIntro').textContent, /lost all its air/);
  evidence.close();
  focus = 'pd';
  get('readCase').click();
  const words = get('readingIntro').textContent;
  setProximaView('control'); stepProximaClimate(5);
  evidence.renewProxima();
  assert.equal(get('readingIntro').textContent, words, 'the text of another planet stays');
});

test('An open reading of a neighbour follows its map, and leaves the reader where they are', t => {
  const { get } = fixture(t);
  document.getElementById = id => {
    if (!get(id)) document.body.append(Object.assign(document.createElement('button'), { id }));
    return get(id);
  };
  let painted = true;
  const evidence = createEvidence({ resolveLc: () => null, caseInfo: () => ({}), renderModel() {}, painted: id => id === 'M31' && painted });
  evidence.setSolar('M31', 'Andromeda · M31', 'A note about something else');
  get('readSolar').click();
  const sections = get('readingSections'), says = () => sections.children.flatMap(d => d.children.map(c => c.textContent)).join(' ');
  assert.match(says(), /The measured map is not on screen/);
  // The comparison may lie on top. Closing it returns to the button that opened it.
  const offer = get('openGalaxyField'), first = sections.children[1], heading = first.children[0].textContent;
  offer.focus();
  first.open = true;
  get('readingBody').scrollTop = 90;
  evidence.renew('M33');
  assert.match(says(), /not on screen/);
  // The request for its map has failed for good. The text already says that a model stands in, so nobody is moved.
  const paragraph = first.children[0];
  paragraph.focus();
  evidence.renew('M31');
  assert.equal(document.activeElement, paragraph);
  assert.equal(sections.children[1], first, 'nothing is written again');
  offer.focus();
  painted = false;
  evidence.renew('M31');
  assert.doesNotMatch(says(), /not on screen/);
  assert.match(says(), /Gaia/);
  assert.equal(get('openGalaxyField'), offer);
  assert.equal(document.activeElement, offer);
  assert.equal(get('readingBody').scrollTop, 90);
  const again = sections.children.filter(d => d.open);
  assert.deepEqual(again.map(d => d.children[0].textContent), [heading]);
  // A paragraph that opens again on its own does not move the page, one that the reader opens does.
  get('readingBody').bounds = { top: 50, bottom: 220 };
  again[0].bounds = { top: 170, bottom: 470 };
  for (const top of [90, 210]) { again[0].dispatchEvent(new Event('toggle')); assert.equal(get('readingBody').scrollTop, top); }
  // Focus stays with its heading. From inside a paragraph that is gone it moves to the close button. A closed reading stays closed.
  const headings = () => sections.children.slice(1).map(d => d.children[0]);
  const kept = headings()[0];
  kept.focus();
  painted = true;
  evidence.renew('M31');
  assert.notEqual(document.activeElement, kept);
  assert.equal(document.activeElement, headings().find(h => h.textContent === kept.textContent));
  sections.children[1].children[1].focus();
  painted = false;
  evidence.renew('M31');
  assert.equal(document.activeElement, get('readingClose'));
  painted = true;
  evidence.renew('M31');
  evidence.close();
  painted = false;
  evidence.renew('M31');
  assert.equal(get('readingDialog').open, false);
});
