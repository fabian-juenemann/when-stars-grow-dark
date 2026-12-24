import { attempt } from './optional-asset.js';
import { PLANCK_FIELD as field, loadPlanckField, planckColour, planckPixel, planckSample } from './planck-field.js';

function node(tag, id, text) {
  const el = document.createElement(tag);
  if (id) el.id = id;
  if (text) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  return el;
}

// Mollweide sky as seen from Earth. The central meridian is at x = 150,
// Galactic north is up and longitude increases to the left.
function skyPoint(l, b) {
  const phi = b * Math.PI / 180;
  let t = phi;
  for (let i = 0; i < 8 && Math.abs(t) < Math.PI / 2; i++) {
    t -= (2 * t + Math.sin(2 * t) - Math.PI * Math.sin(phi)) / (2 + 2 * Math.cos(2 * t));
  }
  return [150 - 144 * l / 180 * Math.cos(t), 80 - 72 * Math.sin(t)];
}

// Trace the actual edges of the HEALPix parent on northern polar face zero.
// x and y run from 0 to 1 across the enlarged field, including its boundary.
// Ring distances here are in parent cells, not native pixel centres.
export function planckLocatorGeometry() {
  const n = field.parentNside;
  const count = 12 * n * n;
  const ring = n * Math.sqrt(3 * (1 - Math.sin(field.bDeg * Math.PI / 180)));
  const at = (x, y) => {
    const r = ring + y - x;
    const l = 45 + ((field.lDeg - 45) * ring + 45 * (1 - x - y)) / r;
    return skyPoint(l, Math.asin(1 - r * r / (3 * n * n)) * 180 / Math.PI);
  };
  const outline = [];
  for (const [x, y, dx, dy] of [[0, 0, 1, 0], [1, 0, 0, 1], [1, 1, -1, 0], [0, 1, 0, -1]]) {
    for (let j = 0; j < 8; j++) outline.push(at(x + dx * j / 8, y + dy * j / 8));
  }
  const squareDegrees = 4 * Math.PI * (180 / Math.PI) ** 2 / count;
  return { centre: skyPoint(field.lDeg, field.bDeg), outline, count, squareDegrees };
}

function locatorFigure() {
  const { centre: [x, y], outline, count, squareDegrees } = planckLocatorGeometry();
  const figure = node('figure', 'planckSky');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 300 160');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'The field is at Galactic longitude ' + field.lDeg + ' degrees and latitude plus ' +
    field.bDeg.toFixed(2) + ' degrees, high above and to the left of the Galactic centre.');
  function draw(tag, attrs, text) {
    const el = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (text) el.textContent = text;
    svg.append(el);
  }
  draw('ellipse', { cx: 150, cy: 80, rx: 144, ry: 72, class: 'skyRim' });
  for (const rx of [36, 72, 108]) draw('ellipse', { cx: 150, cy: 80, rx, ry: 72 });
  for (const b of [-60, -30, 30, 60]) {
    const [left, top] = skyPoint(180, b);
    draw('path', { d: 'M' + left + ' ' + top + 'H' + (300 - left) });
  }
  draw('path', { d: 'M6 80H294M150 8V152', class: 'skyAxes' });
  for (const [tx, ty, label] of [[150, 21, 'N'], [150, 146, 'S'], [78, 84, '90°'], [150, 84, '0°'], [222, 84, '270°']]) {
    draw('text', { x: tx, y: ty }, label);
  }
  draw('text', { x: 21, y: y + 4, class: 'skyLabel' }, 'Field');
  draw('path', { d: 'M40 ' + y + 'H' + (x - 8), class: 'skyGuide' });
  draw('circle', { cx: x, cy: y, r: 7, class: 'skyGuide' });
  draw('polygon', { points: outline.map(([a, b]) => a.toFixed(3) + ',' + b.toFixed(3)).join(' ') });
  const caption = node('figcaption');
  caption.append(node('strong', '', 'l ' + field.lDeg + '°   b +' + field.bDeg.toFixed(2) + '°'),
    node('p', '', 'The oval shows the whole sky from Earth. The gold patch inside the ring covers ' +
      squareDegrees.toFixed(2) + ' square degrees, one part in ' + count.toLocaleString('en-GB') + '.'),
    node('p', '', 'Galactic north is up and longitude increases to the left. In the enlarged field, north is towards the top right.'));
  figure.append(svg, caption);
  return figure;
}

function methods() {
  const details = node('details', 'planckMethods');
  details.append(node('summary', '', 'Method and sources'));
  const paragraph = text => details.append(node('p', '', text));
  paragraph('Planck measured the sky at several frequencies. The SMICA method combines them to separate the cosmic microwave background from foreground emission. One microkelvin (µK) is one millionth of a kelvin.');
  paragraph('This field is centred on Galactic longitude (l) ' + field.lDeg.toFixed(2) + '° and latitude (b) +' + field.bDeg.toFixed(2) +
    '°. Galactic north is towards the upper right. Longitude increases towards the upper left. The whole sky map uses a Mollweide projection so that equal areas on the sky cover equal areas on the map.');
  paragraph('The square follows the original HEALPix grid. Each of its ' + field.side + ' × ' + field.side +
    ' pixels covers the same area as a square ' + field.pixelArcmin.toFixed(2) + ' arcminutes across. The angular resolution is ' +
    field.fwhmArcmin + ' arcminutes (full width at half maximum), so neighbouring pixels can share the same signal.');
  paragraph('The 2018 Planck release (PR3) supplies the SMICA temperature field I_STOKES. All 16,384 pixels pass both the confidence and inpainting masks. We used no replacement values from I_STOKES_INP.');
  paragraph('We reordered the pixels from HEALPix NESTED cell ' + field.parent + ' at NSIDE ' + field.parentNside +
    ' into a square at NSIDE ' + field.nside + ' and applied our own false colours. The cursor reports one pixel at a time, rounded to 0.1 µK without interpolation.');
  paragraph('Use the arrow keys to move one pixel, Shift with an arrow to move eight, or Home to return to the centre.');
  paragraph('Data from ' + field.credit + '. Reordered and colour mapped under CC BY-NC 3.0 IGO.');
  const sources = node('div', 'planckSources');
  for (const [label, url] of [
    ['Planck SMICA map at IRSA', field.sourcePage],
    ['Planck component separation paper', field.paper],
    ['ESA archive terms', field.terms],
    ['CC BY-NC 3.0 IGO licence', field.licence]
  ]) {
    const link = node('a', '', label);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.referrerPolicy = 'no-referrer';
    link.setAttribute('aria-label', label + ' (opens in a new tab)');
    sources.append(link);
  }
  details.append(sources);
  return details;
}

function paint(canvas, data) {
  // The packed rows already run from top to bottom. Keep the 128 × 128
  // backing store intact, including under magnification and on Retina screens.
  const ctx = canvas.getContext('2d', { alpha: false });
  const pixels = ctx.createImageData(field.side, field.side);
  const rgb = [0, 0, 0];
  for (let i = 0; i < data.length; i++) {
    planckColour(data[i] * 1e6, rgb);
    pixels.data.set(rgb, i * 4);
    pixels.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
}

function createPanel() {
  const dialog = node('dialog', 'planckWindow');
  dialog.setAttribute('aria-labelledby', 'planckTitle');
  dialog.setAttribute('aria-describedby', 'planckIntro');
  const header = node('header');
  const close = node('button', 'planckClose', '×');
  close.setAttribute('aria-label', 'Close Planck map');
  close.autofocus = true;
  header.append(node('h2', 'planckTitle', 'Planck’s microwave sky'), close);
  const body = node('div', 'planckBody');
  const survey = node('div', 'planckSurvey');
  const intro = node('p', 'planckIntro', 'Blue shows cooler patches of the cosmic microwave background and red shows warmer ones.');
  const readout = node('div', 'planckReadout');
  const value = node('strong', 'planckValue');
  const position = node('span', 'planckPosition');
  const spoken = node('span', 'planckSpoken');
  spoken.setAttribute('role', 'status');
  spoken.setAttribute('aria-atomic', 'true');
  readout.append(value, position, spoken);

  const figure = node('figure', 'planckFigure');
  const surface = node('div', 'planckSurface');
  const map = node('canvas', 'planckMap');
  map.width = map.height = field.side;
  map.tabIndex = 0;
  map.setAttribute('role', 'application');
  map.setAttribute('aria-label', 'Explore the Planck temperature field');
  map.setAttribute('aria-describedby', 'planckHint planckSpoken');
  map.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight Home');
  const cursor = node('span', 'planckCursor');
  cursor.setAttribute('aria-hidden', 'true');
  surface.append(map, cursor);
  const scale = node('figcaption', 'planckScale');
  const stops = Array.from({ length: 9 }, (_, i) =>
    'rgb(' + planckColour((i / 4 - 1) * field.colourLimit).join(',') + ')');
  scale.style.setProperty('--planck-colours', stops.join(','));
  scale.append(node('span', '', '−' + field.colourLimit), node('span', '', '0 µK'), node('span', '', '+' + field.colourLimit));
  figure.append(surface, scale);
  const hint = node('p', 'planckHint', 'Point, drag or use the arrow keys to read a pixel.');
  const credit = node('small', 'planckCredit', field.credit + ' · 2018');
  const notice = node('div', 'planckNotice');
  const status = node('span', 'planckStatus');
  status.setAttribute('role', 'status');
  const retry = node('button', 'planckRetry', 'Try again');
  notice.append(status, retry);
  survey.append(intro, readout, figure, hint, credit);
  const locator = node('details', 'planckLocator');
  locator.append(node('summary', '', 'Where is this field?'));
  const details = methods();
  body.append(notice, survey, locator, details);
  dialog.append(header, body);
  document.body.append(dialog);

  let origin, request, data, selected, pointer;
  const centre = planckPixel(field.lDeg, field.bDeg);
  const within = n => Math.min(field.side - 1, Math.max(0, n));
  function select(x, y, announce = false) {
    if (!data) return;
    const sample = planckSample(data, within(x), within(y));
    if (!sample || sample.masked) return;
    selected = sample;
    map.dataset.x = String(sample.x);
    map.dataset.y = String(sample.y);
    cursor.style.left = (sample.x + .5) * 100 / field.side + '%';
    cursor.style.top = (sample.y + .5) * 100 / field.side + '%';
    const delta = Number(sample.microK.toFixed(1));
    const temperature = (delta > 0 ? '+' : '') + delta.toFixed(1);
    const lon = sample.lDeg.toFixed(3), lat = sample.bDeg.toFixed(3);
    value.textContent = temperature.replace('-', '−') + ' µK';
    position.textContent = 'l ' + lon + '°   b +' + lat + '°';
    // Hover must not fill a screen reader's announcement queue.
    if (announce) spoken.textContent = temperature + ' microkelvin. Galactic longitude ' +
      lon + ' degrees, latitude plus ' + lat + ' degrees.';
  }
  function point(event, announce) {
    const rect = map.getBoundingClientRect();
    select(Math.floor((event.clientX - rect.left) * field.side / rect.width),
      Math.floor((event.clientY - rect.top) * field.side / rect.height), announce);
  }
  map.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    map.focus({ preventScroll: true });
    pointer = event.pointerId;
    map.setPointerCapture(pointer);
    point(event, false);
  });
  map.addEventListener('pointermove', event => {
    if (event.pointerId === pointer || (pointer == null && event.pointerType === 'mouse')) point(event, false);
  });
  map.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer) return;
    point(event, true);
    pointer = null;
  });
  const dropPointer = event => {
    if (event.pointerId === pointer) pointer = null;
  };
  map.addEventListener('lostpointercapture', dropPointer);
  map.addEventListener('pointercancel', dropPointer);
  map.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !selected) return;
    const distance = event.shiftKey ? 8 : 1;
    let { x, y } = selected;
    switch (event.key) {
      case 'ArrowLeft': x -= distance; break;
      case 'ArrowRight': x += distance; break;
      case 'ArrowUp': y -= distance; break;
      case 'ArrowDown': y += distance; break;
      case 'Home': ({ x, y } = centre); break;
      default: return;
    }
    event.preventDefault();
    select(x, y, true);
  });

  async function load() {
    const { signal } = request;
    dialog.dataset.state = 'loading';
    survey.hidden = retry.hidden = true;
    notice.hidden = false;
    status.textContent = 'Loading Planck measurements…';
    try {
      if (!data) {
        const samples = await attempt(signal => loadPlanckField(undefined, { signal }), { ms: 30000, closing: signal });
        if (signal.aborted || !dialog.open) return;
        paint(map, samples);
        data = samples;
      }
      select(centre.x, centre.y, true);
      notice.hidden = true;
      survey.hidden = false;
      dialog.dataset.state = 'ready';
    } catch {
      if (signal.aborted || !dialog.open) return;
      dialog.dataset.state = 'error';
      status.textContent = 'The Planck measurements could not be loaded.';
      retry.hidden = false;
    }
  }

  function restore() {
    if (dialog.open || !request) return;
    request.abort();
    request = pointer = null;
    if (origin?.isConnected) origin.focus({ preventScroll: true });
    origin = null;
  }
  function dismiss() {
    dialog.close();
    restore();
  }
  retry.addEventListener('click', () => { close.focus({ preventScroll: true }); void load(); });
  close.addEventListener('click', dismiss);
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
  for (const tab of [locator, details]) {
    tab.addEventListener('toggle', () => {
      if (!dialog.open || !tab.open) return;
      (tab === locator ? details : locator).open = false;
      if (tab === locator && locator.childElementCount === 1) locator.append(locatorFigure());
      // Reveal the new content with as little disturbance to the field as possible.
      const bounds = body.getBoundingClientRect(), rect = tab.getBoundingClientRect();
      body.scrollTop += Math.min(rect.top - bounds.top, Math.max(0, rect.bottom - bounds.bottom));
    });
  }
  return trigger => {
    if (dialog.open) return dialog;
    request?.abort();
    request = new AbortController();
    origin = trigger || document.activeElement;
    locator.open = details.open = false;
    dialog.showModal();
    close.focus({ preventScroll: true });
    body.scrollTop = 0;
    void load();
    return dialog;
  };
}

// No DOM, canvas, listeners or requests until the reader chooses the field.
let panel;
export function openPlanckWindow(trigger) {
  panel ??= createPanel();
  return panel(trigger);
}
