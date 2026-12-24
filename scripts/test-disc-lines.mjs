// The lines that show how the disc of the Milky Way is bent carry the colours of their key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice(9), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
const { warpHeight } = await import('../src/galaxy-warped.js');

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const linear = hex => hex.match(/../g).map(h => parseInt(h, 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);

test('The bent disc reaches the full colours of its key', () => {
  const scene = read('src/scene-cosmic.js'), css = read('style.css');
  const [, full, up, down] = scene.match(/const FULL = ([\d.]+), UP = \[([^\]]+)\], DOWN = \[([^\]]+)\]/);
  for (const [name, colour] of [['wl-up', up], ['wl-dn', down]]) {
    const key = linear(css.match(new RegExp('\\.' + name + ' \\{ background: #([0-9a-f]{6})'))[1]);
    colour.split(',').map(Number).forEach((c, i) => assert.ok(Math.abs(c - key[i]) < .01, name));
  }
  // Beside the open list the key stands clear of the line of levels on every height of a window: 50 % + half the line + half a button.
  const [, border] = read('star-list.css').match(/\(max-height: (\d+)px\) \{ body\.stars-open \.warp-legend \{ left/), bottom = +css.match(/\.warp-legend \{\s+position: absolute; right: 20px; bottom: (\d+)px/)[1];
  for (let h = +border + 1; h < 1400; h++) assert.ok(h / 2 + Math.min(300, .46 * h) / 2 + 22 <= h - bottom - 28, h + ' px');
  let high = 0, low = 0;
  for (let i = 0; i < 360; i++) { const a = i * Math.PI / 180, y = warpHeight(1.04 * Math.cos(a), 1.04 * Math.sin(a)); high = Math.max(high, y); low = Math.min(low, y); }
  assert.ok(high >= +full && -low >= +full, `measured ${low.toFixed(3)} to ${high.toFixed(3)}`);
});
