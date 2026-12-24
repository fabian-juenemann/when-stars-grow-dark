import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A view at rest settles into the mean of a few frames, and saved pictures do so at once.
// Each check runs lines of the application, once as they are and once with a deliberate fault.
const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
function section(source, first, after) {
  const i = source.indexOf(first), j = source.indexOf(after, i + first.length);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}
function proves(name, check, ...faults) {
  test(name, () => {
    check(engine);
    for (const [good, bad] of faults) {
      assert.equal(engine.split(good).length, 2, 'one place for the fault: ' + good);
      assert.throws(() => check(engine.replace(good, () => bad)), assert.AssertionError, 'finds the fault ' + bad);
    }
  });
}

proves('only a view that has stopped drawing settles', source => {
  const line = new Function('gate', 'resting', 'activeSceneKey', 'cosmic', 'stage', 'still', 'camera', 'proof',
    section(source, '    const quiet=resting', '    updateGate(gate);'));
  const settles = (gate, resting, scene = 'cosmic', refining = false, sharp = true, moving = false) => {
    const stage = {}, asked = [];
    line(gate, resting, scene, { galaxyRefining: refining, sharpenNeighbours: () => sharp }, stage, { update(rest) { asked.push([rest, stage.continuous]); } }, 'camera', { recede: { moving } });
    assert.equal(asked.length, 1, 'asked in every frame, so that movement ends the still image');
    // The Stage must not draw on by itself while the picture settles.
    if (asked[0][0]) assert.equal(asked[0][1], false);
    return asked[0][0];
  };
  assert.equal(settles(false, true), true);
  assert.equal(settles(false, false), false);
  // The Milky Way gains its own samples first.
  assert.equal(settles(false, true, 'cosmic', true), false);
  assert.equal(settles(false, true, 'hypotheses', true), true);
  // So do the Magellanic Clouds: no frame of the mean has fewer steps than the finished picture.
  assert.equal(settles(false, true, 'cosmic', false, false), false);
  // So does a class that steps back: its fade would smear into the mean.
  assert.equal(settles(false, true, 'hypotheses', false, true, true), false);
  // The start screen keeps its opening frame.
  assert.equal(settles(true, false), false);
  assert.equal(settles(true, true), false);
}, ['!(quiet&&sharp&&!proof.recede.moving)', '!(quiet&&!proof.recede.moving)'], ['&&!proof.recede.moving', ''], ['still.update(!gate&&!stage.continuous);', 'still.update(resting);'],
  ['still.update(!gate&&!stage.continuous);', 'still.update(!stage.continuous);'],
  ['still.update(!gate&&!stage.continuous);', 'if(!stage.continuous)still.update(!gate);']);

proves('all frames of one still image show the same moment', source => {
  const line = new Function('still', 'sec', 'flow', 'let simTime=1;' + section(source, '    if (!still.count) simTime', '    stage.time = simTime;') + 'return simTime');
  assert.equal(line({ count: 0 }, .5, 1), 1.5);
  assert.equal(line({ count: 1 }, .5, 1), 1);
  assert.equal(line({ count: 12 }, .5, 1), 1);
  // A view that nobody touches runs out softly before it stands still.
  assert.equal(line({ count: 0 }, .5, .5), 1.25);
  assert.equal(line({ count: 0 }, .5, 0), 1);
}, ['if (!still.count) simTime += sec * flow;', 'if (!still.count||1) simTime += sec * flow;'],
  ['if (!still.count) simTime += sec * flow;', 'if (!still.count) simTime += sec;']);

proves('a saved picture settles after its last live frame', source => {
  for (const settled of [false, true]) {
    const log = [];
    new Function('cosmic', 'stage', 'still', 'forgetPast', section(source, '  function savedFrame(', '\n  built();\n') + '\nsavedFrame();')(
      { galaxySettled: settled, settleNeighbours() { log.push('settle'); } }, { draw() { log.push('draw'); } }, { take() { log.push('take'); } }, () => {});
    assert.deepEqual(log, ['settle', 'draw', 'take']);
  }
}, ['    savedView();\n    still.take();\n', '    still.take();\n    savedView();\n'],
  ['    savedView();\n    still.take();\n', '    savedView();\n']);

test('the start prepares the still image without waiting for it', () => {
  assert.match(engine, /for \(const final of \[withGlare, withoutGlare\]\) void still\.prepare\(final\);/);
  assert.match(engine, /const still = stage\.own\(new StillImage\(stage\)\);/);
});

proves('a restored context prepares the still image again, a lost one does not', source => {
  const asked = [], app = new Function('still', 'withGlare', 'withoutGlare', 'const hud={},audio={},stage={request(){}};' +
    section(source, '  const warmJobs = ', '  const caps = features') + 'return{stage,start(){' + section(source, '  warmStill = ', '  await nextFrame();') + '}};')(
    { prepare(final) { asked.push(final); return Promise.resolve(true); } }, 'glare', 'plain');
  // The context can go before the start gets as far as this.
  app.stage.onContext(true); app.stage.onContext(false);
  assert.deepEqual(asked.splice(0), []);
  app.start();
  assert.deepEqual(asked.splice(0), ['glare', 'plain']);
  app.stage.onContext(true);
  assert.deepEqual(asked, []);
  app.stage.onContext(false);
  assert.deepEqual(asked, ['glare', 'plain']);
}, ['rewarmSky?.();warmStill?.();', 'rewarmSky?.();']);
