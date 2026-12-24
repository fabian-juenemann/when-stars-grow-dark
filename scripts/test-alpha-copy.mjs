// Run node --test scripts/test-alpha-copy.mjs offline.
// Read the controls of the page without a browser or renderer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { skyReading } from '../src/sky-reading.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const hud = read('src/hud.js');
const buttons = [...read('index.html').matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)];

// The two physical distances come from separate parallaxes in ALPHA-CENTAURI.md.
// Akeson et al. (2021) measured the pair. Gaia (2026) measured Proxima.
const pairLy = 3261.56378 / 750.81;
const distances = { pair: pairLy.toFixed(2), proxima: (3261.56378 / 768.063).toFixed(3) };

async function loadLandmarks() {
  const previous = globalThis.window;
  globalThis.window ??= {};
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (!name.startsWith('/saltkit/')) return next(name, context);
      const url = new URL('../../salt-engine/' + name.slice(9), import.meta.url);
      return { url: url.href, shortCircuit: true };
    }
  });
  try {
    const { ALPHA_CEN_LANDMARK: alpha, SUN_LANDMARK: sun } = await import('../src/esa-context.js');
    const { SCALE_GIANTS_LIST: giants } = await import('../src/stage-scale-giants.js');
    const { KM_PER_LY: kmPerLy, GALAXY_RADIUS_LY: galaxyRadiusLy } = await import('../src/config.js');
    return { alpha, sun, giants, kmPerLy, galaxyRadiusLy };
  } finally {
    hooks.deregister();
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
}
const { alpha, sun, giants, kmPerLy, galaxyRadiusLy } = await loadLandmarks();

// Both orders occur. A label must give each distance to the right star.
function checkDistances(label, expected = ['pair', 'proxima']) {
  assert.ok(label, 'Missing Alpha Centauri label');
  const text = label.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&');
  const names = text.match(/\b(?:A(?:\s*(?:[+/&,]|and)\s*)?B|bright pair|Proxima)\b/gi) || [];
  const order = names.map(name => /^Proxima$/i.test(name) ? 'proxima' : 'pair');
  assert.deepEqual([...order].sort(), [...expected].sort(), text);
  assert.deepEqual(text.match(/\b\d+\.\d+\b/g), order.map(name => distances[name]), text);
  assert.match(text, /\b(?:ly|light-years?)\b/i);
  if (/\bly\b/i.test(text)) assert.equal(text.match(/\b\d+\.\d+\s*ly\b/gi)?.length, order.length, text);
}

test('The search index accepts both distances with their unit', () => {
  const terms = hud.match(/\{\s*c:\s*ALPHA_CEN_LANDMARK\b[^{}]*?\bhay:\s*['"]([^'"]+)['"]/)?.[1];
  for (const query of ['alpha centauri', 'proxima', '4.34 ly', '4.246 ly', 'proxima 4.246 ly']) {
    assert.ok(terms?.includes(query), 'Missing search term ' + query);
  }
  assert.deepEqual([...new Set(terms.match(/\b\d+\.\d+\b/g))].sort(), Object.values(distances).sort());
});

test('The place in the Milky Way uses the measured distance to the binary barycentre', () => {
  const radius = Math.hypot(alpha.x - sun.x, alpha.y - sun.y, alpha.z - sun.z);
  assert.ok(Math.abs(radius * galaxyRadiusLy - pairLy) < 0.000005);
});

test('The HUD and reading guide distinguish the pair from its nearer companion', () => {
  assert.ok(Math.abs(alpha.distLy - pairLy) < 0.000005);
  checkDistances(alpha.headlineMetric + ' ' + alpha.headlineUnit);
  checkDistances(alpha.distLabel);
  const proxima = alpha.worlds.find(body => body.id === 'proxima');
  const distance = proxima.stats.slice(0, 3).find(entry => entry.k === 'Distance');
  assert.equal(distance?.v, distances.proxima + ' ly');
  for (const text of [alpha.summary, proxima.note]) {
    assert.match(text, /Proxima.*511,000 years/);
    assert.match(text, /barely moves|almost still/);
  }
  const guide = skyReading('ALPHA_CEN', { focus: 'full' });
  checkDistances(guide.sections.find(section => /Proxima.*\blight-years?\b/.test(section.text))?.text);
});

test('Both visit controls give the right distances', () => {
  function oneButton(attr) {
    const matches = buttons.filter(([, attrs]) => attrs.trim().split(/\s+/).includes(attr));
    assert.equal(matches.length, 1, attr);
    const [, attrs, text] = matches[0];
    return { title: attrs.match(/\btitle="([^"]+)"/)?.[1], text: text.trim() };
  }
  checkDistances(oneButton('id="btnFreeAlphaCen"').title);
  checkDistances(oneButton('id="btnVisitAlphaCen"').text, ['pair']);
});

test('The Tarantula comparison uses the same Proxima distance in text and geometry', () => {
  const field = giants.find(item => item.id === 'tarantula');
  const pin = field.refs.find(ref => ref.id === 'prox');
  checkDistances(pin.label + ' ' + pin.sub, ['proxima']);
  assert.ok(Math.abs(pin.diamKm / kmPerLy - Number(distances.proxima)) < 1e-10);
});
