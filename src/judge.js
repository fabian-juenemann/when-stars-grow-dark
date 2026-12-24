// "Judge for yourself", a voluntary part on the cards of a few stars. Which stars, and all that is said about them, stands in
// data/judge-for-yourself.json. scripts/judge-entries.mjs checks those entries and lists the valid ones in manifest.json, so
// that a card knows without a further request whether it has the button. The file itself is asked for when the button is
// pressed. Any other card, the film and the first flight never see this part.
import { SITE } from './config.js';
import { attempt } from './optional-asset.js';
import { chartSteps, drawChart } from './judge-chart.js';
import { offeredStars, sameRelease } from './judge-data.js';

const NAME = 'Judge for yourself';
const STEPS = ['Look', 'Colour', 'From Earth', 'The study'];
const NEXT = ['Show the colours', 'Show the view from Earth', 'What does the study say?'];
const ASK = ['What do you think happened?', 'Does this change your mind?', 'Your final answer?'];
const GLIDE = 700;
// Whatever lies above the panel closes first, by the order of the page itself.
const ABOVE = '#helpPopover:not([hidden]), #audioPopover:not([hidden]), #exploreIntro:not([hidden]), #visitCard:not([hidden]), dialog[open], body.cinema-view, body.hud-hidden';

const loadTexts = file => attempt(async signal => {
  const answer = await fetch(SITE.dataRoot + file, { signal });
  if (!answer.ok) throw Error('Texts: ' + answer.status);
  return answer.json();
}, { ms: 20000 });

function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  return el;
}
const join = list => list.map(line => line?.text ?? line).join(' ');

/** What the last step says about the way of the visitor. It never calls an answer right or wrong. */
export function verdict(texts, story, first, now) {
  const name = id => texts.options.find(o => o.id === id).title;
  const way = first === now ? `You stayed with “${name(now)}”.` : `You started with “${name(first)}” and ended with “${name(now)}”.`;
  if (now === 'open') return way + ' That is where the study stands as well.';
  if (story.study.ideas.some(idea => idea.answer === now)) return way + ' The study names this among its possible explanations. None is established.';
  return way + ' ' + (story.study.notes?.[now] ? join(story.study.notes[now])
    : 'The study does not list this idea among its explanations for this star, so it offers no argument for or against it here.');
}

export function createJudge({ manifest, drawer, place, curveOf, groundOf, still = () => false, closed = () => {}, hush = () => {}, bare = () => {}, load = loadTexts }) {
  let button, star = null, run = 0, texts = null, view = null;
  const offered = offeredStars(manifest);
  // One answer sheet for each star, only as long as the page is open.
  const sheets = new Map();

  function offer(state) {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = state === 'failed' ? 'Could not load. Try again' : NAME;
  }

  async function press() {
    if (view || button.hasAttribute('aria-busy')) return;
    const id = star, turn = ++run;
    if (!(sheets.get(id)?.reached > 2)) hush();
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Loading';
    try {
      const words = texts ?? await load(manifest.judge.file);
      const story = words?.stars?.find(row => row.gaia === id), curve = curveOf(id);
      // Words for another version of the study are never shown, whatever the list in the manifest says.
      if (words?.stars && (!story || !sameRelease(story.dataset?.doi, manifest))) {
        offered.delete(id);
        if (turn === run) button.hidden = true;
        return;
      }
      const telescope = story?.telescope ? words.telescopes[story.telescope] : null;
      const ground = telescope ? await groundOf(story.telescope, id) : null;
      if (turn !== run) return;
      if (!story || !curve?.t_day?.length || (story.telescope && !ground?.points?.length)) throw Error('Incomplete');
      texts = words;
      const steps = chartSteps(curve, ground, telescope);
      offer();
      show(id, story, steps, curve, telescope);
    } catch {
      if (turn === run) offer('failed');
    }
  }

  function show(id, story, steps, curve, telescope) {
    if (!sheets.has(id)) sheets.set(id, { step: 0, reached: 0, first: null, now: null });
    const sheet = sheets.get(id), scroller = drawer.querySelector('.drawer-scroll'), scrolled = scroller.scrollTop;
    const root = node('section', 'judge');
    root.setAttribute('aria-label', NAME);
    const head = node('header'), leave = node('button', 'judge-close', '×'), names = node('div');
    leave.setAttribute('aria-label', 'Leave and return to the card');
    names.append(node('b', '', NAME), node('span', '', 'Gaia DR4 ' + id));
    head.append(names, leave);
    const bar = node('ol', 'judge-steps');
    const chart = node('div', 'judge-chart'), key = node('div', 'judge-key'), read = node('p', 'judge-read'), note = node('p', 'judge-note');
    chart.tabIndex = 0;
    chart.setAttribute('role', 'application');
    read.setAttribute('aria-live', 'polite');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    chart.append(svg);
    const page = node('div', 'judge-page'), go = node('div', 'judge-go');
    const body = node('div', 'judge-body');
    body.append(bar, chart, key, read, note, page, go, node('p', 'judge-credit',
      'Measurement: ESA/Gaia/DPAC' + (telescope ? ' and ' + telescope.credit : '') + '. Study catalogue: doi:' + story.dataset.doi));
    root.append(head, body);
    drawer.append(root);
    drawer.classList.add('is-judging');

    let asking = false, span = null, frame = 0, places = [], selected = null;
    const step = () => steps[sheet.step];
    function draw() {
      const w = chart.clientWidth, h = chart.clientHeight;
      if (!w || !h) return;
      svg.setAttribute('width', w); svg.setAttribute('height', h);
      const picture = drawChart(step(), w, h, { span, selected });
      svg.innerHTML = picture.svg;
      places = picture.places;
    }
    function glide(to) {
      cancelAnimationFrame(frame);
      const from = span;
      if (!from || still() || join(from) === join(to)) { span = to; draw(); return; }
      const begin = performance.now();
      const move = now => {
        const u = Math.min(1, Math.max(0, (now - begin) / GLIDE)), e = u * u * (3 - 2 * u);
        span = u < 1 ? from.map((v, i) => v + (to[i] - v) * e) : to;
        draw();
        if (u < 1) frame = requestAnimationFrame(move);
      };
      frame = requestAnimationFrame(move);
    }
    function choose(dot) {
      if (!dot || dot === selected) return;
      selected = dot;
      read.textContent = dot.text;
      draw();
    }

    function question(at) {
      const set = node('fieldset');
      set.append(node('legend', '', ASK[at]));
      for (const o of texts.options) {
        const row = node('label', 'judge-option'), input = node('input'), words = node('span');
        input.type = 'radio'; input.name = 'judgeAnswer'; input.value = o.id;
        input.checked = (at ? sheet.now : sheet.first) === o.id;
        input.disabled = sheet.reached > 2;
        input.addEventListener('change', () => {
          // Another first answer takes the later one along only while the two are the same.
          if (at || sheet.now === sheet.first) sheet.now = o.id;
          if (!at) sheet.first = o.id;
          go.querySelector('button').disabled = false;
        });
        words.append(node('b', '', o.title), node('small', '', o.text));
        row.append(input, words);
        set.append(row);
      }
      return set;
    }
    function ending() {
      const list = [node('p', '', verdict(texts, story, sheet.first, sheet.now))];
      const marked = (curve.marked ?? []).filter(Boolean).length;
      list.push(node('p', '', `The study marked ${marked} of ${curve.t_day.length} visits, ringed in gold. ${join(story.study.text)}`));
      for (const idea of story.study.ideas) {
        const mine = idea.answer === sheet.now, box = node('details'), top = node('summary', '', idea.title);
        box.open = mine;
        if (mine) top.append(node('em', '', 'Your answer'));
        box.append(top);
        for (const [word, lines] of [['For. ', idea.pro], ['Against. ', idea.con]]) {
          const p = node('p');
          p.append(node('b', '', word), join(lines));
          box.append(p);
        }
        list.push(box);
      }
      const last = node('p');
      last.append(node('b', '', 'What could overturn an idea? '), join(story.study.overturn));
      return [...list, last];
    }
    function render(focus) {
      // Whatever the page says or draws about the cause would give the answer away: subtitles, badges, the bar of explanations and
      // the shape in front of the star. All come back after the last answer. A chosen model is put back to the observation. The
      // narration stops, and only the play button of the card starts it again.
      const open = sheet.reached < 3;
      document.body.classList.toggle('is-judging-open', open);
      if (open && !asking) hush();
      if (open !== asking) bare(open);
      asking = open;
      const at = sheet.step, now = step(), part = [story.look, story.colour, story.earth, story.study][at];
      bar.replaceChildren(...STEPS.map((name, i) => {
        const li = node('li'), b = node('button', '', name);
        if (i === at) b.setAttribute('aria-current', 'step');
        b.disabled = i > sheet.reached;
        b.addEventListener('click', () => { sheet.step = i; render(true); });
        li.append(b);
        return li;
      }));
      key.replaceChildren(...now.key.map(([shape, colour, name]) => {
        const s = node('span'), i = node('i', 'is-' + shape);
        i.style.setProperty('--c', colour);
        s.append(i, name);
        return s;
      }));
      chart.setAttribute('aria-label', 'Brightness of the star over time. The left and right arrow keys read each dot.');
      selected = null;
      read.textContent = 'Point at a dot, tap it or use the arrow keys to read it.';
      note.textContent = join([...(now.ground ? telescope.note : texts.notes.level), ...(at === 1 ? texts.notes.colours : []),
        ...(now.beyond ? [now.beyond === 1 ? 'A small arrow marks one point beyond the chart.' : `Small arrows mark ${now.beyond} points beyond the chart.`] : [])]);
      const title = node('h3', '', part.title);
      title.tabIndex = -1;
      page.replaceChildren(title, ...(at < 3 ? [node('p', '', join(part.text)), question(at), ...(sheet.reached > 2 ? [node('p', 'judge-note', 'Your answers are set. “Start again” in the last step clears them.')] : [])] : ending()));
      const b = node('button', at < 3 ? 'judge-next' : 'judge-again', NEXT[at] ?? 'Start again');
      b.disabled = at < 3 && !sheet.now;
      b.addEventListener('click', () => {
        if (at < 3) { sheet.step = at + 1; sheet.reached = Math.max(sheet.reached, sheet.step); }
        else Object.assign(sheet, { step: 0, reached: 0, first: null, now: null });
        render(true);
      });
      go.replaceChildren(b);
      glide(now.span);
      if (focus) { body.scrollTop = 0; title.focus({ preventScroll: true }); }
    }

    const near = event => {
      const box = chart.getBoundingClientRect(), px = event.clientX - box.left, py = event.clientY - box.top;
      let best = null, least = event.pointerType === 'touch' ? 1600 : 700;
      for (const p of places) {
        const d = (p.x - px) ** 2 + (p.y - py) ** 2;
        if (d < least) { least = d; best = p.dot; }
      }
      choose(best);
    };
    chart.addEventListener('pointermove', near);
    chart.addEventListener('pointerdown', near);
    chart.addEventListener('keydown', event => {
      const all = step().read, end = all.length - 1;
      let i = all.indexOf(selected);
      if (i < 0 && selected) i = all.findIndex(d => d.t === selected.t);
      const to = { ArrowRight: Math.min(end, i + 1), ArrowLeft: Math.max(0, i - 1), Home: 0, End: end }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      choose(all[to]);
    });
    leave.addEventListener('click', () => shut(true));
    // Flight keys and shortcuts of the page stay silent while the panel is in use.
    root.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation(); });
    const escape = event => {
      if (event.key !== 'Escape' || event.isComposing || document.querySelector(ABOVE)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) shut(true);
    };
    window.addEventListener('keydown', escape, { capture: true });
    const size = new ResizeObserver(draw);
    size.observe(chart);
    view = { end(focus) {
      cancelAnimationFrame(frame);
      size.disconnect();
      window.removeEventListener('keydown', escape, { capture: true });
      root.remove();
      drawer.classList.remove('is-judging');
      document.body.classList.remove('is-judging-open');
      if (asking) bare(false);
      scroller.scrollTop = scrolled;
      if (focus) button.focus({ preventScroll: true });
    } };
    render(true);
  }

  function shut(focus = false) {
    if (!view) return;
    const old = view;
    view = null;
    old.end(focus);
    closed();
  }

  return {
    get isOpen() { return !!view; },
    close: shut,
    /** The star of the card, or null for the film, a rehearsal and a closed card. */
    setCase(item) {
      const id = item && !item.isContext ? String(item.source_id || item.id) : null;
      const next = offered.has(id) && curveOf(id)?.t_day?.length ? id : null;
      if (next && next === star) return;
      run++;
      shut();
      star = next;
      if (!star) { if (button) button.hidden = true; return; }
      if (!button) {
        button = node('button', 'learn-button');
        button.id = 'judgeCase';
        button.addEventListener('click', press);
        place.append(button);
      }
      offer();
      button.hidden = false;
    }
  };
}
