// Run with node --test scripts/test-chapter-scrim.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const rule = css.match(/\.chapter-card::before\s*\{([^}]*)\}/)?.[1];
const sizes = [[110, 56], [280, 116], [361, 84], [420, 94], [460, 123], [580, 185]];

function offset(value, extent) {
  if (value.endsWith('px')) return parseFloat(value);
  const [, pct, px] = value.match(/calc\(([-.\d]+)%\s*-\s*([\d.]+)px\)/);
  return Number(pct) * extent / 100 - Number(px);
}

function ellipse(w, h) {
  const values = rule.match(/inset:\s*([^;]+)/)[1].match(/calc\([^)]+\)|-?[\d.]+px/g);
  const [top, right, bottom, left] = values.map((v, i) => offset(v, i % 2 ? w : h));
  const width = w - left - right;
  const height = h - top - bottom;
  const radii = rule.match(/ellipse\s+([\d.]+)%\s+([\d.]+)%\s+at\s+center/);
  assert.ok(radii, 'Use explicit radii to avoid the default farthest corner');
  const stops = [...rule.matchAll(/(?:rgba\([^)]*,\s*([\d.]+)\)|transparent)\s*([\d.]+)%/g)]
    .map(([, alpha, pct]) => [Number(pct) / 100, Number(alpha ?? 0)]);
  return {
    x: left + width / 2, y: top + height / 2, width, height,
    rx: width * radii[1] / 100, ry: height * radii[2] / 100, stops
  };
}

test('the previous farthest corner clipped a visible shadow across both axes', () => {
  // At the furthest horizontal and vertical midpoints the old ellipse
  // still had over 13 per cent opacity. Coordinates are physical pixels.
  const alpha = 0.24 * (1 - Math.SQRT1_2) / (1 - 0.48);
  assert.ok(alpha > 0.13);
  for (const [w, h, top, left, dpr, y, x] of [
    [420, 94, 96, 44, 1, 310],
    [460, 123, 96, 44, 1, 339, 724],
    [361, 84, 158, 16, 2, 724]
  ]) {
    const box = ellipse(w, h);
    // Keep the observed lower and right edges fixed in screen space.
    assert.equal(Math.round((top + box.y + box.height / 2) * dpr), y);
    if (x != null) assert.equal(Math.round((left + box.x + box.width / 2) * dpr), x);
  }
});

test('the chapter shadow fades before the outermost pixel on all four sides', () => {
  for (const [w, h] of sizes) {
    const { width, height, rx, ry, stops } = ellipse(w, h);
    const [end, alpha] = stops.at(-1);
    assert.equal(alpha, 0);
    assert.ok(rx * end <= width / 2 - 1);
    assert.ok(ry * end <= height / 2 - 1);
    for (let i = 1; i < stops.length; i++) {
      assert.ok(stops[i][0] > stops[i - 1][0]);
      assert.ok(stops[i][1] <= stops[i - 1][1]);
    }
  }
});

test('wrapping preserves the centre and the inner contrast of the chapter shadow', () => {
  for (const [w, h] of sizes) {
    const { x, y, rx, ry, stops } = ellipse(w, h);
    assert.ok(Math.abs(x - (0.32 * (w + 360) - 140)) < 0.5);
    assert.ok(Math.abs(y - (0.46 * (h + 240) - 120)) < 0.5);
    assert.deepEqual(stops[0], [0, 0.62]);
    const [inner, alpha] = stops[1];
    assert.equal(alpha, 0.24);
    const previous = 0.48 * Math.SQRT2;
    assert.ok(Math.abs(rx * inner - previous * 0.68 * (w + 360)) < 1);
    assert.ok(Math.abs(ry * inner - previous * 0.54 * (h + 240)) < 1);
  }
});
