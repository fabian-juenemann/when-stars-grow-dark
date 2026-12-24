import { attempt } from './optional-asset.js';

// The camera for each comparison is at the Sun. These angles describe
// the cropped tangent plane, including a clockwise quarter turn for M33.
const survey = {
  width: 640, height: 640,
  instrument: 'Digitized Sky Survey 2',
  licence: 'CC BY 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
  rightsUrl: 'https://esahubble.org/copyright/'
};

export const GALAXY_FIELDS = [
  {
    ...survey,
    id: 'M31', publicId: 'Andromeda · M31',
    raDeg: 10.75207048, decDeg: 41.26100758, northRightDeg: -1.896224, fovDeg: 3.01534137,
    source: 'https://esahubble.org/images/heic1502b/',
    credit: 'NASA, ESA, Digitized Sky Survey 2 (Acknowledgement: Davide De Martin)',
    changes: 'The viewer crops the original photograph. Optional circles mark M32 and M110.',
    files: ['m31.jpg'],
    intro: 'Find M32 just below the bright centre of Andromeda. Its other bright companion, M110, lies above and to the right.',
    cue: 'Mark M32 and M110',
    marks: [[335,404], [422,226]],
    detail: 'The model tilts the disc by 77.5° from a face-on view. The north-western side is closer to us. The two companions help check the direction and scale of the view.',
    maps: 'The ring and the dust lanes follow ultraviolet and infrared maps.',
    study: 'Andromeda’s orientation',
    studyUrl: 'https://arxiv.org/pdf/1205.6865#page=37'
  },
  {
    ...survey,
    id: 'M33', publicId: 'Triangulum · M33',
    raDeg: 23.46265576, decDeg: 30.66507483, northRightDeg: -0.159503, fovDeg: 1.43269344,
    source: 'https://esahubble.org/images/heic1901f/',
    credit: 'ESO/Digitized Sky Survey 2. Acknowledgement: Davide De Martin',
    changes: 'The viewer crops the original tiles and turns the picture 90° clockwise. An optional circle marks NGC 604.',
    files: Array.from({ length: 9 }, (_, i) => 'm33-' + (i % 3 + 1) + '-' + (Math.floor(i / 3) + 1) + '.jpg'),
    intro: 'Look above and left of the centre for a pink cloud. This is NGC 604, a nursery for massive stars in one of Triangulum’s spiral arms.',
    cue: 'Mark NGC 604',
    marks: [[252,267]],
    detail: 'The model tilts the disc by 54° from a face-on view. It places NGC 604 along its observed direction. Every depth along the line of sight remains an estimate.',
    maps: 'The spiral arms follow ultraviolet and infrared maps.',
    study: 'Triangulum’s orientation',
    studyUrl: 'https://arxiv.org/pdf/2507.01158#page=2'
  }
];

// While the measured map of a galaxy is missing, a painted model stands in for it.
const PAINTED = 'The measured map is not on screen. The shape, the dust and every point of the model are painted.';

function node(tag, id, text) {
  const part = document.createElement(tag);
  if (id) part.id = id;
  if (text) part.textContent = text;
  if (tag === 'button') part.type = 'button';
  return part;
}

function source(label, url) {
  const a = node('a', '', label);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.referrerPolicy = 'no-referrer';
  a.setAttribute('aria-label', label + ' (opens in a new tab)');
  return a;
}

async function drawSurvey(field, canvas, signal) {
  const images = field.files.map(file => {
    const image = new Image();
    image.src = './assets/galaxies/' + file;
    return image;
  });
  const cancel = () => images.forEach(image => image.removeAttribute('src'));
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await Promise.all(images.map(image => image.decode()));
    if (signal.aborted) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (field.id === 'M31') {
      const [image] = images;
      if (image.naturalWidth !== 1280 || image.naturalHeight !== 828) throw Error('Unexpected survey dimensions');
      ctx.drawImage(image, -320, -94);
    } else {
      // The level 3 tiles start at (256, 256). The crop starts at (333, 331).
      ctx.translate(canvas.width, 0);
      ctx.rotate(Math.PI / 2);
      ctx.imageSmoothingEnabled = false;
      images.forEach((image, i) => {
        if (image.naturalWidth !== 256 || image.naturalHeight !== 256) throw Error('Unexpected tile dimensions');
        ctx.drawImage(image, (i % 3) * 256 - 77, Math.floor(i / 3) * 256 - 75);
      });
    }
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

function createPanel() {
  const dialog = node('dialog', 'galaxyObservation');
  dialog.setAttribute('aria-labelledby', 'galaxyTitle galaxyVantage');
  dialog.setAttribute('aria-describedby', 'galaxyIntro galaxyHint');
  const header = node('header');
  const title = node('h2', 'galaxyTitle');
  const vantage = node('span', 'galaxyVantage', 'Earth’s view');
  const close = node('button', 'galaxyClose', '×');
  close.autofocus = true;
  close.setAttribute('aria-label', 'Close comparison');
  header.append(title, vantage, close);

  const body = node('div', 'galaxyBody');
  const figure = node('figure', 'galaxyFigure');
  figure.setAttribute('aria-describedby', 'galaxyCredit');
  const choices = node('div', 'galaxyChoices');
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-label', 'Choose what to show');
  const photoOnly = node('button', 'galaxyPhotoOnly', 'DSS2 photo');
  const both = node('button', 'galaxyBoth', 'Compare');
  const modelOnly = node('button', 'galaxyModelOnly', '3D model');
  choices.append(photoOnly, both, modelOnly);

  const view = node('div', 'galaxyView');
  const layers = node('div', 'galaxyLayers');
  const marks = node('div', 'galaxyMarks');
  marks.setAttribute('aria-hidden', 'true');
  const divider = node('div', 'galaxyDivider');
  divider.setAttribute('aria-hidden', 'true');
  divider.append(node('span', '', '‹ ›'));
  const split = node('input', 'galaxySplit');
  split.type = 'range';
  split.min = '0';
  split.max = '100';
  split.dir = 'ltr';
  split.setAttribute('aria-label', 'Photograph on the left, model on the right');
  split.setAttribute('aria-describedby', 'galaxyHint');
  const notice = node('div', 'galaxyNotice');
  const status = node('span');
  status.setAttribute('role', 'status');
  const retry = node('button', 'galaxyRetry', 'Try again');
  notice.append(status, retry);
  view.append(layers, marks, divider, split, notice);
  figure.append(choices, view);

  const reading = node('section', 'galaxyReading');
  reading.setAttribute('aria-labelledby', 'galaxyTitle');
  const intro = node('p', 'galaxyIntro');
  const hint = node('p', 'galaxyHint', 'Drag the line or use the arrow keys to compare the sky photograph with the model.');
  const toggle = node('button', 'galaxyToggle');
  toggle.setAttribute('aria-controls', 'galaxyMarks');
  const credit = node('small', 'galaxyCredit');
  const links = node('div', 'galaxySources');
  const details = node('details', 'galaxyDetails');
  const alignment = node('p');
  const interpretation = node('p');
  const study = node('div');
  details.append(node('summary', '', 'How the views align'), alignment, interpretation, study);
  reading.append(intro, hint, toggle, credit, links, details);
  body.append(figure, reading);
  dialog.append(header, body);
  document.body.append(dialog);

  let origin, field, render, request;
  function showMarks(on) {
    toggle.setAttribute('aria-pressed', String(on));
    marks.hidden = !on;
  }
  function compare(value) {
    split.value = String(value);
    split.setAttribute('aria-valuetext', value + '% photograph, ' + (100 - value) + '% model');
    view.style.setProperty('--photo-share', value + '%');
    const active = value === 0 ? modelOnly : value === 100 ? photoOnly : both;
    divider.hidden = active !== both;
    for (const button of [photoOnly, both, modelOnly]) button.setAttribute('aria-pressed', String(button === active));
    layers.firstElementChild.setAttribute('aria-hidden', String(active === photoOnly));
    layers.lastElementChild.setAttribute('aria-hidden', String(active === modelOnly));
  }
  function state(next) {
    dialog.dataset.state = next;
    const ready = next === 'ready';
    for (const el of [photoOnly, both, modelOnly, split, toggle]) el.disabled = !ready;
    layers.hidden = !ready;
    notice.hidden = ready;
    retry.hidden = next !== 'error';
    status.textContent = ready ? '' : next === 'loading' ? 'Preparing both views…' : 'The comparison could not be loaded.';
  }
  async function load() {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    // Keep an unfinished render away from a new view after a rapid close.
    const photo = node('canvas', 'galaxyPhoto');
    const model = node('canvas', 'galaxyModel');
    for (const c of [photo, model]) {
      c.width = field.width;
      c.height = field.height;
      c.setAttribute('role', 'img');
    }
    photo.setAttribute('aria-label', field.publicId + ' photographed from Earth by the Digitized Sky Survey');
    model.setAttribute('aria-label', 'Reconstruction of ' + field.publicId + ' from the same direction');
    layers.replaceChildren(model, photo);
    compare(60);
    showMarks(false);
    interpret();
    state('loading');
    try {
      const paint = render, target = field;
      const [, plate] = await Promise.all([
        attempt(signal => drawSurvey(target, photo, signal), { ms: 30000, closing: signal }),
        Promise.resolve().then(() => !signal.aborted && paint(target, model, signal))
      ]);
      if (signal.aborted || !dialog.open) return;
      if (model.width !== field.width || model.height !== field.height) throw Error('Unexpected model dimensions');
      interpret(plate);
      state('ready');
    } catch {
      if (signal.aborted || !dialog.open) return;
      request.abort();
      state('error');
    }
  }
  // Only a finished plate says which model it shows, the measured map or the painted stand-in.
  function interpret(plate) {
    interpretation.textContent = [field.detail, plate && (plate.measured ? field.maps : PAINTED),
      'Colours and brightness in the model are illustrative.'].filter(Boolean).join(' ');
  }
  function restore() {
    if (dialog.open || !request) return;
    request.abort();
    request = render = null;
    layers.replaceChildren();
    const opener = origin;
    origin = null;
    if (document.activeElement !== document.body && document.activeElement !== opener) return;
    // The opener can stand in the reading panel, which is still open behind this one.
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    if (document.activeElement === document.body && !document.querySelector('dialog[open]')) {
      document.querySelector('.mode-btn[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
  }
  function dismiss() {
    if (dialog.open) dialog.close();
    restore();
  }
  photoOnly.addEventListener('click', () => compare(100));
  both.addEventListener('click', () => compare(60));
  modelOnly.addEventListener('click', () => compare(0));
  split.addEventListener('input', () => compare(Number(split.value)));
  toggle.addEventListener('click', () => showMarks(marks.hidden));
  retry.addEventListener('click', () => { close.focus({ preventScroll: true }); void load(); });
  close.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  dialog.addEventListener('close', restore);
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      if (!event.repeat) dismiss();
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const b = dialog.getBoundingClientRect();
    if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) dismiss();
  });
  details.addEventListener('toggle', () => {
    if (dialog.open && details.open) details.scrollIntoView({ block: 'nearest' });
  });

  return (data, trigger, renderModel) => {
    if (dialog.open) return dialog;
    field = data;
    render = renderModel;
    origin = trigger || document.activeElement;
    dialog.dataset.id = field.id;
    title.textContent = field.publicId;
    intro.textContent = field.intro;
    toggle.textContent = field.cue;
    credit.textContent = field.credit;
    links.replaceChildren(source('Survey photograph', field.source), source(field.licence, field.licenceUrl));
    alignment.textContent = 'The Digitized Sky Survey 2 combines ground-based photographs. Both views span ' +
      field.fovDeg.toFixed(2) + '°. North lies ' + Math.abs(field.northRightDeg).toFixed(2) +
      '° left of the top. East is to the left.';
    study.replaceChildren(source(field.study, field.studyUrl));
    marks.replaceChildren(...field.marks.map(([x, y]) => {
      const spot = node('span');
      spot.style.left = 100 * x / field.width + '%';
      spot.style.top = 100 * y / field.height + '%';
      return spot;
    }));
    details.open = false;
    dialog.showModal();
    close.focus({ preventScroll: true });
    body.scrollTop = reading.scrollTop = 0;
    void load();
    return dialog;
  };
}

// The renderer supplies one 640 pixel square view at the requested bearing
// and answers { measured }: whether that view shows the measured map.
// Moving the slider changes only the visible portion of the photograph.
let panel;
export function openGalaxyObservation(id, trigger, renderModel) {
  const field = GALAXY_FIELDS.find(item => item.id === id);
  if (!field || typeof renderModel !== 'function') return null;
  panel ??= createPanel();
  return panel(field, trigger, renderModel);
}
