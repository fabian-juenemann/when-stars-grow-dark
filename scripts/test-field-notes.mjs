// Run with node --test scripts/test-field-notes.mjs. No browser or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFieldNotes, fieldNoteFile, indexFieldNotes } from '../src/field-notes.js';
import { fieldTopics } from '../src/field-topics.js';

const read = key => JSON.parse(readFileSync(new URL('../research-' + key + '.json', import.meta.url), 'utf8'));

test('source and standalone collections share ranks and use their respective file names', () => {
  for (const key of ['landmarks', 'images', 'ideas']) {
    const path = fieldNoteFile(key);
    globalThis.__FIELD_IDEAS_FILE__ = 'research-ideas.json';
    try { assert.equal(fieldNoteFile(key), 'research-' + key + '.json'); }
    finally { delete globalThis.__FIELD_IDEAS_FILE__; }
    const data = JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
    assert.equal(indexFieldNotes(key, data)().length, 100);
  }
});

test('Creating the controls leaves the collections unloaded', t => {
  const requests = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected request'));
  createFieldNotes().close();
  assert.equal(requests.mock.callCount(), 0);
});

for (const key of ['landmarks', 'images', 'discoveries']) {
  test(key + ' keep all source records, credits and original ranks', () => {
    const rows = read(key);
    const search = indexFieldNotes(key==='discoveries'?'ideas':key, rows);
    assert.equal(search().length, 100);
    for (const [i, item] of search().entries()) {
      const { row } = item;
      assert.equal(row, rows[i]);
      assert.equal(row.rank, i + 1);
      assert.deepEqual(search('#' + row.rank), [item]);
      assert.ok(search(row.title, row.type).includes(item));
      for (const field of ['title', 'region', 'facility', 'hook', 'credit', 'use']) assert.ok(row[field].trim());
      assert.ok(Number.isInteger(row.year));
      const addresses = [row.source];
      if (key === 'landmarks') {
        assert.ok(row.raDeg >= 0 && row.raDeg < 360 && Number.isFinite(row.raDeg));
        assert.ok(Number.isFinite(row.decDeg) && Math.abs(row.decDeg) <= 90);
        assert.ok(row.anchor && ['field', 'object'].includes(row.positionKind));
        addresses.push(row.positionSource);
      }
      if (key === 'images') {
        assert.ok(row.band);
        addresses.push(row.rightsUrl);
      }
      if (key === 'discoveries') assert.ok(row.detail);
      for (const address of addresses) {
        const url = new URL(address);
        assert.equal(url.protocol, 'https:');
        assert.ok(!url.username && !url.password);
      }
    }
    for (const type of ['observation', 'reconstruction', 'hypothesis']) {
      assert.deepEqual(search('', type).map(item => item.row), rows.filter(row => row.type === type));
    }
  });
}

test('Search accepts punctuation and accents without changing ranks', () => {
  const search = indexFieldNotes('images', read('images'));
  assert.deepEqual(search('Bételgeuse').map(item => item.row.rank), [2, 34]);
  assert.deepEqual(search('#02 dimming').map(item => item.row.rank), [2]);
  assert.equal(search('#101').length, 0);
});

test('Every note has a subject and every listed rank exists exactly once in its topic', () => {
  const sources = { landmarks: 'landmarks', images: 'images', ideas: 'discoveries' };
  const topics = fieldTopics();
  assert.equal(new Set(topics.map(t => t.id)).size, topics.length);
  for (const [key, file] of Object.entries(sources)) {
    const search = indexFieldNotes(key, read(file));
    for (const item of search()) assert.ok(item.topics.length, key + ' #' + item.row.rank);
    for (const t of topics) {
      const ranks = search(t.name).map(item => item.row.rank);
      assert.deepEqual(ranks, t[key], key + ' ' + t.name);
      assert.ok(t.landmarks.length + t.images.length + t.ideas.length > 1, t.id);
      for (const alias of t.terms) assert.deepEqual(search(alias).map(item => item.row.rank), ranks, alias);
    }
  }
});

test('Topic names find the subject, not a passing mention or part of another word', () => {
  const find = ['landmarks', 'images', 'ideas'].map(key =>
    indexFieldNotes(key, read(key === 'ideas' ? 'discoveries' : key)));
  const ranks = query => find.map(search => search(query).map(item => item.row.rank));
  for (const term of ['quas', 'quasar', 'Quasars', 'Quasare', 'QSO']) {
    assert.deepEqual(ranks(term), [[92, 94], [], [74, 85, 88]]);
  }
  assert.deepEqual(ranks('Schwarze Löcher'), ranks('black hole'));
  assert.ok(ranks('Nebulae')[0].includes(40));
  assert.ok(!ranks('supernovae')[0].includes(20));
  assert.ok(!ranks('Star clusters')[0].includes(83));
  assert.deepEqual(ranks('NGC6505'), [[81], [58], [80]]);
  assert.deepEqual(ranks('Messier 87'), ranks('M87'));
  assert.deepEqual(ranks('M1'), [[40], [], []]);
  assert.deepEqual(ranks('Io'), [[], [], []]);
  assert.equal(find[0]('quasars', 'hypothesis').length, 0);
});

test('Reject incomplete lists, duplicate ranks and unknown evidence types', () => {
  const rows = read('landmarks');
  assert.throws(() => indexFieldNotes('landmarks', rows.slice(1)));
  assert.throws(() => indexFieldNotes('landmarks', [rows[1], ...rows.slice(1)]));
  assert.throws(() => indexFieldNotes('landmarks', [{ ...rows[0], type: 'unknown' }, ...rows.slice(1)]));
});
