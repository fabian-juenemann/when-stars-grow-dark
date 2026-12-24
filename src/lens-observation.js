import { attempt } from './optional-asset.js';

// These are photographs along the line of sight from Earth. Never project
// a multiple image onto the sky of a travelling observer.
const webb = {
  licence: 'CC BY 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
  rightsUrl: 'https://esawebb.org/copyright/',
  changes: 'The viewer crops the original Webb archive tiles. Optional markers and a scale bar appear on separate layers.'
};

function grid(level, column, row, columns, rows, trim = 0) {
  const files = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    files.push([level, column + i, row + j].join('-') + '.jpg');
  }
  return { files, columns, trim };
}

// The standalone exporter reads these same credits and files.
export const LENS_FIELDS = [
  {
    id: 'CL_PANDORA',
    publicId: 'Pandora’s Cluster',
    ...webb,
    instrument: 'Webb',
    intro: 'Gravity bends light from a distant galaxy around the cluster. Look for the same bright knot above and below the middle of the picture.',
    description: 'Two stretched, reddish images of one galaxy. The upper knot lies just right of centre and the lower one to the left.',
    study: 'Bergamini et al. (2023), Table A.1',
    studyUrl: 'https://doi.org/10.1051/0004-6361/202244575',
    measurements: 'The lens model places the cluster at redshift 0.3072. The two knots are images 1.1a and 1.1b of a single region at redshift 1.688. They appear 11.50 arcseconds apart. A third image lies outside this crop.',
    arcsecPerPixel: 5.554948473999914e-6 * 3600,
    north: '42.36° clockwise from the top',
    source: 'https://esawebb.org/images/weic2305a/',
    credit: 'NASA, ESA, CSA, I. Labbe (Swinburne University of Technology), R. Bezanson (University of Pittsburgh), A. Pagan (STScI)',
    // ESA/Webb full resolution image at x 2816, y 7552. The two points
    // project to (3348,7786) and (3182,8337) in the published image.
    size: 1024,
    ...grid(7, 11, 29, 4, 5, 128),
    marks: [[532,234], [366,785]]
  },
  {
    id: 'CL_BULLET',
    publicId: 'Bullet Cluster',
    ...webb,
    instrument: 'Webb',
    intro: 'Follow the golden arc. Light from a distant galaxy reaches us by different paths, so one bright patch appears twice along the curve.',
    description: 'A golden arc curves past a pale galaxy. Two images of the same patch lie along the arc, from upper left to lower right.',
    study: 'Rihtaršič et al. (2026), Appendix A',
    studyUrl: 'https://doi.org/10.1051/0004-6361/202659214',
    measurements: 'The lens model places the cluster at redshift 0.296. The two marks identify K4a.1 and K4a.2 in a galaxy at redshift 2.7768. They appear 7.79 arcseconds apart. Its third image lies outside this crop.',
    arcsecPerPixel: 8.67414978777559e-6 * 3600,
    north: '16.32° clockwise from the top',
    source: 'https://esawebb.org/images/bullet-cluster/',
    credit: 'NASA, ESA, CSA, STScI, J. Jee (Yonsei University, UC Davis), S. Cha (Yonsei University), K. Finner (Caltech/IPAC)',
    // ESA/Webb crop at x 2560, y 1536. Registering 199 catalogue positions
    // to the released JPEG shifts its AVM projection by (−106.5,+246) px.
    // The corrected positions are (2819,1836) and (2983,2024).
    size: 768,
    ...grid(6, 10, 6, 3, 3),
    marks: [[259,300], [423,488]]
  },
  {
    id: 'CL_NGC6505',
    publicId: 'NGC 6505',
    instrument: 'Euclid',
    intro: 'A galaxy almost directly behind NGC 6505 appears as an Einstein ring. Its light forms four bright images around the foreground galaxy.',
    description: 'A faint ring surrounds the bright centre of NGC 6505. Four bright patches sit near one, four, seven and eleven o’clock.',
    study: 'Euclid Collaboration (2025), Tables 2 and 3',
    studyUrl: 'https://doi.org/10.1051/0004-6361/202453014',
    measurements: 'The foreground galaxy lies at redshift 0.04243 and the background galaxy at 0.4058. The lens model gives an Einstein radius of 2.500 arcseconds. The four marks follow the published image positions.',
    arcsecPerPixel: 1 / 80,
    north: 'at the top',
    source: 'https://www.esa.int/media/close-up-of-the-einstein-ring-around-galaxy-ngc-6505',
    credit: 'ESA/Euclid/Euclid Consortium/NASA, image processing by J.-C. Cuillandre, G. Anselmi, T. Li',
    licence: 'CC BY-SA 3.0 IGO',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/igo/',
    rightsUrl: 'https://www.esa.int/Services/Creative_Commons_Attribution-ShareAlike_3.0_IGO_CC_BY-SA_3.0_IGO_Licence',
    changes: 'The viewer displays the original Euclid JPEG unchanged. Optional markers and a scale bar appear on separate layers.',
    // Euclid Table 3 gives offsets in arcseconds, west and north positive.
    // In this release x = 400 + 80 west, y = 400 − 80 north.
    size: 800,
    files: ['ngc6505.jpg'],
    marks: [[524,246], [590,463], [286,550], [274,235]]
  }
];

function node(tag, id, text) {
  const el = document.createElement(tag);
  if (id) el.id = id;
  if (text) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  return el;
}

function link(text, url) {
  const el = node('a', '', text);
  el.href = url;
  el.target = '_blank';
  el.rel = 'noopener noreferrer';
  el.referrerPolicy = 'no-referrer';
  el.setAttribute('aria-label', text + ' (opens in a new tab)');
  return el;
}

async function photograph(canvas, data, signal) {
  const { size, files, columns = 1, trim = 0 } = data;
  const side = size / columns;
  const images = files.map((file, i) => {
    const image = new Image();
    image.src = './assets/lensing/' + file;
    return { image, x: (i % columns) * side, y: Math.floor(i / columns) * side - trim };
  });

  const cancel = () => images.forEach(({ image }) => image.removeAttribute('src'));
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await Promise.all(images.map(({ image }) => image.decode()));
    if (signal.aborted) return;
    // Paint the original archive pixels once, at integer coordinates. The
    // independent marker layer never writes to the photograph.
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d', { alpha: false });
    for (const { image, x, y } of images) {
      if (image.naturalWidth !== side || image.naturalHeight !== side) throw Error('Image size changed');
      ctx.drawImage(image, x, y);
    }
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

function createPanel() {
  const dialog = node('dialog', 'lensObservation');
  dialog.setAttribute('aria-labelledby', 'lensTitle lensVantage');
  dialog.setAttribute('aria-describedby', 'lensIntro');
  const header = node('header');
  const title = node('h2', 'lensTitle');
  const vantage = node('span', 'lensVantage');
  const close = node('button', 'lensClose', '×');
  close.autofocus = true;
  close.setAttribute('aria-label', 'Close observation');
  header.append(title, vantage, close);

  const body = node('div', 'lensBody');
  const figure = node('figure', 'lensFigure');
  const view = node('div', 'lensView');
  const canvas = node('canvas', 'lensPhoto');
  canvas.setAttribute('role', 'img');
  const marks = node('div', 'lensMarks');
  marks.setAttribute('aria-hidden', 'true');
  const scale = node('div', 'lensScale');
  scale.setAttribute('role', 'img');
  scale.setAttribute('aria-label', 'The scale bar spans two arcseconds');
  scale.append(node('span', '', '2″'));
  const notice = node('div', 'lensNotice');
  const status = node('span');
  status.setAttribute('role', 'status');
  const retry = node('button', 'lensRetry', 'Try again');
  notice.append(status, retry);
  view.append(canvas, marks, scale, notice);
  const caption = node('small', 'lensCredit');
  figure.setAttribute('aria-describedby', 'lensCredit');
  figure.append(view);

  const text = node('section', 'lensText');
  text.setAttribute('aria-labelledby', 'lensTitle');
  const intro = node('p', 'lensIntro');
  const controls = node('div', 'lensTools');
  const toggle = node('button', 'lensToggle', 'Markers');
  toggle.setAttribute('aria-controls', 'lensMarks');
  const ruler = node('button', 'lensScaleToggle', 'Scale');
  ruler.setAttribute('aria-controls', 'lensScale');
  ruler.setAttribute('aria-label', 'Scale bar of two arcseconds');
  controls.append(toggle, ruler);
  const details = node('details', 'lensDetails');
  const measurements = node('p');
  const direction = node('p');
  const study = node('div');
  details.append(node('summary', '', 'Measurements'), measurements, direction, study);
  const sources = node('div', 'lensSources');
  text.append(intro, controls, caption, sources, details);
  body.append(figure, text);
  dialog.append(header, body);
  document.body.append(dialog);

  let origin, request, current;
  function annotate(button, layer, show) {
    button.setAttribute('aria-pressed', String(show));
    layer.hidden = !show;
  }
  async function load() {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    dialog.dataset.state = 'loading';
    toggle.disabled = ruler.disabled = retry.hidden = canvas.hidden = true;
    notice.hidden = false;
    status.textContent = 'Loading observation…';
    try {
      await attempt(signal => photograph(canvas, current, signal), { ms: 30000, closing: signal });
      if (signal.aborted || !dialog.open) return;
      notice.hidden = true;
      toggle.disabled = ruler.disabled = canvas.hidden = false;
      dialog.dataset.state = 'ready';
    } catch {
      if (signal.aborted || !dialog.open) return;
      status.textContent = 'The photograph could not be loaded.';
      retry.hidden = false;
      dialog.dataset.state = 'error';
    }
  }
  function restore() {
    if (dialog.open || !request) return;
    request.abort();
    request = null;
    canvas.width = canvas.height = 1;
    const opener = origin;
    origin = null;
    const active = document.activeElement;
    if (active !== document.body && active !== opener) return;
    // The opener can stand in the reading panel, which is still open behind this one.
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    // A moving target may have left the field during the observation.
    if (document.activeElement === document.body && !document.querySelector('dialog[open]')) {
      document.querySelector('.mode-btn[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
  }
  function dismiss() {
    if (dialog.open) dialog.close();
    restore();
  }
  close.addEventListener('click', dismiss);
  toggle.addEventListener('click', () => annotate(toggle, marks, marks.hidden));
  ruler.addEventListener('click', () => annotate(ruler, scale, scale.hidden));
  retry.addEventListener('click', () => { close.focus({ preventScroll: true }); void load(); });
  dialog.addEventListener('close', restore);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      if (!event.repeat) dismiss();
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dismiss();
  });
  details.addEventListener('toggle', () => {
    if (dialog.open && details.open) details.scrollIntoView({ block: 'nearest' });
  });

  return (data, trigger) => {
    if (dialog.open) return dialog;
    origin = trigger || document.activeElement;
    current = data;
    dialog.dataset.id = data.id;
    title.textContent = data.publicId;
    vantage.textContent = 'Earth’s view · ' + data.instrument + ' image';
    intro.textContent = data.intro;
    canvas.setAttribute('aria-label', data.description);
    caption.textContent = data.credit;
    measurements.textContent = data.measurements;
    // Webb supplies the native scale in degrees per pixel. The four Euclid
    // knots give 80 pixels per arcsecond in the released square image.
    const field = data.size * data.arcsecPerPixel;
    scale.style.width = 100 * 2 / field + '%';
    direction.textContent = 'The field is ' + field.toFixed(1) + '″ wide. North is ' + data.north +
      '. One arcsecond is 1/3600 of a degree.';
    study.replaceChildren(link(data.study, data.studyUrl));
    sources.replaceChildren(link(data.columns ? 'Cropped from Webb' : 'Original image', data.source),
      link(data.licence, data.licenceUrl));
    marks.replaceChildren(...data.marks.map(([x, y]) => {
      const marker = node('span');
      marker.style.left = 100 * x / data.size + '%';
      marker.style.top = 100 * y / data.size + '%';
      return marker;
    }));
    details.open = false;
    annotate(toggle, marks, false);
    annotate(ruler, scale, false);
    dialog.showModal();
    close.focus({ preventScroll: true });
    body.scrollTop = text.scrollTop = 0;
    void load();
    return dialog;
  };
}

// Keep the entire viewer and all image requests out of the film.
let panel;
export function openLensObservation(id, trigger) {
  const data = LENS_FIELDS.find(field => field.id === id);
  if (!data) return null;
  panel ??= createPanel();
  return panel(data, trigger);
}
