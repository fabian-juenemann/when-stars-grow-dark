import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';
import { createStarBrowse } from '../src/star-index.js';

globalThis.window ??= {};
const { normalizeWalkableStars } = await import('../src/pk1895-data.js');
const read = file => JSON.parse(readFileSync(firstData(file), 'utf8'));
const manifest = read('manifest.json');
const { all1915: stars } = normalizeWalkableStars(
  read(manifest.walkableFile), read(manifest.showcaseMetaFile), read(manifest.showcaseLightcurvesFile));
const film = new Map([5, 2, 19].map((rank, i) => [stars.find(s => s.showcase_index === rank).source_id, i + 1]));
const { rows, groups, search } = createStarBrowse(stars, film);

test('Browsing without a query covers each source once and keeps reference cases distinct', () => {
  const members = [...groups.values()].flatMap(g => g.stars);
  assert.equal(rows.length, 1915);
  assert.equal(members.length, rows.length);
  assert.deepEqual(new Set(members), new Set(rows));
  assert.equal(groups.get('repeated-dips').stars.length, 157);
  assert.equal(groups.get('other-dips').stars.length, 3);
  assert.ok(groups.get('other-dips').stars.every(s => s.stageType.startsWith('known-')));
  for (const { stars: scope } of groups.values()) {
    assert.equal(search(scope, ''), scope);
    assert.deepEqual(search(scope, scope[0].source_id), [scope[0]]);
  }
});

test('Plain language searches respect the current selection and possible classifications', () => {
  const check = (word, code) => assert.deepEqual(new Set(search(rows, word)), new Set(groups.get(code).stars));
  check('brighter', 'brightening');
  check('dimmed again', 'repeated-dips');
  check('irregular', 'complex-dips');
  check('measurement errors', 'instrument-artefact');
  assert.equal(search(rows, 'fainter').length, 1672);
  assert.equal(search(groups.get('brightening').stars, 'fainter').length, 0);
  assert.equal(search(rows, 'agn').length, 2);
  assert.deepEqual(search(rows, 'quasar').map(s => s.simbad_types), ['QSO']);
  assert.deepEqual(search(rows, 'bl lac').map(s => s.simbad_types), ['BLL']);
});
