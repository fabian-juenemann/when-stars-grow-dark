// Run node --test scripts/test-attempt.mjs offline.
import assert from 'node:assert/strict';
import test from 'node:test';
import { attempt } from '../src/optional-asset.js';

const settled = () => new Promise(setImmediate);
// A request that waits until the test answers it.
function line() {
  const tries = [];
  return { tries, ask: signal => { const reply = Promise.withResolvers(); tries.push({ signal, ...reply }); return reply.promise; } };
}

test('An answer in time or an error of the request ends the try', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { tries, ask } = line(), dropped = [], drop = value => dropped.push(value);
  const good = attempt(ask, { ms: 50, drop });
  assert.equal(tries.length, 1, 'the request starts at once');
  tries[0].resolve('map');
  assert.equal(await good, 'map');
  t.mock.timers.tick(1000);
  assert.equal(tries[0].signal.aborted, false, 'the deadline ends with the answer');
  const bad = attempt(ask, { ms: 50, drop });
  tries[1].reject(Error('offline'));
  await assert.rejects(bad, /offline/);
  await assert.rejects(attempt(() => { throw Error('no such file'); }), /no such file/);
  assert.deepEqual(dropped, []);
});

test('A stalled request is aborted, its late answer dropped and the next try is new', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { tries, ask } = line(), dropped = [], drop = value => dropped.push(value);
  const first = attempt(ask, { ms: 50, drop });
  t.mock.timers.tick(49);
  assert.equal(tries[0].signal.aborted, false);
  t.mock.timers.tick(1);
  await assert.rejects(first, /No answer within 0\.05 s/);
  assert.equal(tries[0].signal.aborted, true);
  const second = attempt(ask, { ms: 50, drop });
  assert.equal(tries[1].signal.aborted, false);
  tries[0].resolve('late');
  await settled();
  assert.deepEqual(dropped, ['late']);
  tries[1].resolve('new');
  assert.equal(await second, 'new');
  // An error that comes after the deadline is nobody's concern any more.
  const third = attempt(ask, { ms: 50 });
  t.mock.timers.tick(50);
  await assert.rejects(third);
  tries[2].reject(Error('late'));
  await settled();
});

test('A scene that closes ends every open try, and no other can start', async () => {
  const { tries, ask } = line(), closing = new AbortController(), dropped = [];
  const open = attempt(ask, { closing: closing.signal, drop: value => dropped.push(value) });
  closing.abort();
  await assert.rejects(open, { name: 'AbortError' });
  assert.equal(tries[0].signal.aborted, true);
  tries[0].resolve('late');
  await settled();
  assert.deepEqual(dropped, ['late']);
  await assert.rejects(attempt(ask, { closing: closing.signal }), { name: 'AbortError' });
  assert.equal(tries.length, 1);
});
