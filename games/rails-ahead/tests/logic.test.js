'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('the stationmaster brings the train home in every level, at the speed of a person', () => {
  for (let n = 1; n <= 70; n++) {
    const level = L.createLevel(n);
    assert.ok(L.robot(level, { beat: n < 12 ? 4 : n < 28 ? 3 : 2.3 }).won, `level ${n}`);
    const best = Math.min(...[1.1, 1.3, 1.5, 1.8, 2.2].map((far) => L.robot(level, { far })).filter((r) => r.won).map((r) => r.used));
    assert.equal(level.target, best, `level ${n}`);
  }
});

test('nothing stands on top of anything else', () => {
  for (let n = 1; n <= 70; n++) {
    const level = L.createLevel(n);
    const all = [level.start.at, level.end.at, ...level.stops, ...level.rocks, ...level.holes];
    assert.equal(new Set(all).size, all.length, `level ${n}`);
  }
});

test('pieces lead on, or are closed', () => {
  assert.equal(L.through(5, 0), 0);
  assert.equal(L.through(5, 1), -1);
  assert.equal(L.through(3, 2), 1, 'from above to the right');
  assert.equal(L.through(3, 3), 0);
  assert.equal(L.through(3, 1), -1);
  for (let d = 0; d < 4; d++) assert.equal(L.through(15, d), d);
});

const small = (more = {}) => ({ w: 3, h: 1, start: { at: 0, d: 1 }, end: { at: 2, d: 1 }, stops: [], rocks: [], holes: [], laid: { 0: 10 }, wait: 2, pace: 1, seed: 1, ...more });

test('without track the train stops, with track it comes home, and nobody is left behind', () => {
  let s = L.begin(small());
  assert.deepEqual(L.pass(small(), s, 100), [], 'it waits for the first piece');
  s.going = true;
  assert.equal(L.pass(small(), s, 100).pop().why, 'gap');
  const level = small({ laid: { 0: 10, 1: 15, 2: 10 }, stops: [1] });
  s = L.begin(level);
  s.going = true;
  assert.ok(L.ready(level, s));
  assert.deepEqual(L.pass(level, s, 100).map((e) => e.type), ['start', 'stop', 'won']);
  const far = small({ h: 2, laid: { 0: 10, 1: 10, 2: 10 }, stops: [4] });
  s = L.begin(far);
  s.going = true;
  assert.equal(L.ready(far, s), false);
  assert.equal(L.pass(far, s, 100).pop().why, 'left');
});

test('molehills are joined, and what lies under the train stays there', () => {
  const level = small({ w: 6, h: 2, holes: [1, 9] });
  assert.deepEqual(L.ahead(level, 0, 1), { at: 10, d: 1 });
  assert.equal(L.ahead(level, 11, 1), null);
  const s = L.begin(level);
  assert.equal(L.lay(level, s, 0, 0), false, 'the first track is fixed');
  assert.equal(L.lay(level, s, 0, 1), false, 'a molehill');
  assert.equal(L.lay(level, s, 0, 2), true);
  assert.equal(s.used, 1);
  assert.equal(s.hand.length, L.HAND);
});
