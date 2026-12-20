// Check the GLSL ES 3.00 smoothstep contract before compiling or opening a browser.
// JavaScript helpers with the same name can deliberately take decreasing edges.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const src = new URL('../src/', import.meta.url);
const number = String.raw`([+-]?\s*(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)[fF]?`;
const call = new RegExp(String.raw`\bsmoothstep\s*\(\s*${number}\s*,\s*${number}\s*,\s*(-?)`, 'g');

// Inspect literal edge pairs in template strings. Leave computed edges to optical tests.
function edges(source) {
  const values = [];
  const tokens = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|\x60(?:\\[\s\S]|[^\x60\\])*\x60/g;
  for (const token of source.matchAll(tokens)) {
    if (token[0][0] !== '\x60') continue;
    const shader = token[0].replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, s => s.replace(/[^\n]/g, ' '));
    for (const match of shader.matchAll(call)) {
      const [a, b] = match.slice(1, 3).map(n => Number(n.replace(/\s/g, '')));
      const line = source.slice(0, token.index + match.index).split('\n').length;
      values.push({ a, b, line, negative: match[3] === '-' });
    }
  }
  return values;
}

test('invalid constant shader edges are detected independently of comments and JavaScript', () => {
  const snippet = [
    'const fade = smoothstep(1, 0, t);',
    'const glsl = \x60',
    '// smoothstep(1., 0., p)',
    'float a = smoothstep(- 0.1, -0.5, p);',
    'float b = smoothstep(3e-1, .30, p);',
    'float c = smoothstep(-1., 0., -p);',
    'float d = smoothstep(hi, lo, p);',
    '\x60;'
  ].join('\n');
  assert.deepEqual(edges(snippet).filter(({ a, b }) => a >= b).map(v => v.line), [4, 5]);
});

test('literal GLSL smoothstep edges increase across the app', () => {
  const violations = [];
  for (const name of readdirSync(src).filter(n => n.endsWith('.js'))) {
    for (const { a, b, line } of edges(readFileSync(new URL(name, src), 'utf8'))) {
      if (!(a < b)) violations.push({ name, line, a, b });
    }
  }
  assert.deepEqual(violations, []);
});

test('the eight decreasing fades keep their original direction and shape', () => {
  const fades = [
    ['esa-context.js', .68, .46], ['esa-context.js', .72, .44],
    ['esa-tribute.js', 1, .88], ['scene-cosmic.js', .15, -.35, 2],
    ['scene-cosmic.js', 1.06, .94], ['scene-solar.js', 66, 8], ['scene-solar.js', 5400, 900]
  ];
  const smooth = (lo, hi, x) => {
    const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
    return t * t * (3 - 2 * t);
  };
  for (const [name, high, low, count = 1] of fades) {
    const actual = edges(readFileSync(new URL(name, src), 'utf8'))
      .filter(({ a, b, negative }) => a === -high && b === -low && negative);
    assert.equal(actual.length, count, name);
    for (const { a, b } of actual) {
      for (let i = -2; i <= 18; i++) {
        const x = low + (high - low) * i / 16;
        assert.ok(Math.abs(smooth(a, b, -x) - (1 - smooth(low, high, x))) < 1e-12);
      }
    }
  }
});

test('ring and scan profiles square signed offsets in their own fragment shader', () => {
  for (const name of ['esa-context.js', 'esa-tribute.js', 'scene-cosmic.js']) {
    const text = readFileSync(new URL(name, src), 'utf8');
    assert.doesNotMatch(text, /\bexp\s*\(\s*-\s*pow\s*\([^;\n]*,\s*2\.0\s*\)\s*\)/, name);
    if (name === 'scene-cosmic.js') {
      for (const offset of ['waveOffset', 'contourOffset', 'trailOffset', 'ringOffset']) {
        assert.ok(text.includes('exp(-' + offset + ' * ' + offset), offset);
      }
    } else {
      const shader = text.split('\x60').find(body => body.includes('float ringProfile('));
      assert.match(shader, /return exp\(-offset \* offset\);/);
      assert.match(shader, /void main\(\)[\s\S]*ringProfile\(\(r -/);
    }
  }
  // Sample both sides of each radial peak with single precision intermediates.
  const f = Math.fround;
  for (const width of [.065, .075, .15, 1 / 9, 1 / 14.5, 1 / 16]) {
    for (let i = 0; i <= 192; i++) {
      const x = f(width * (i - 96) / 8);
      const v = f(x / f(width));
      const value = f(Math.exp(f(-v * v)));
      assert.ok(Number.isFinite(value) && value >= 0 && value <= 1);
      assert.ok(Math.abs(value - Math.exp(-((x / width) ** 2))) < 2e-7);
    }
  }
});
