'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const board = (rows, places) => {
  const kinds = new Array(L.COLS * rows).fill(L.NONE);
  const setting = new Array(L.COLS * rows).fill(1);
  for (const [x, y, kind, way] of places) { kinds[y * L.COLS + x] = kind; setting[y * L.COLS + x] = way; }
  return [{ rows, kinds }, setting];
};

test('marbles follow ramps, and fall straight on where there is none', () => {
  const [level, setting] = board(4, [[3, 0, L.RAMP, 1], [4, 1, L.FIXED, -1], [3, 2, L.NONE, 1]]);
  assert.deepEqual(L.roll(level, setting, 3), [[3, 0], [4, 1], [3, 2], [3, 4]]);
});

test('a seesaw sends every next marble the other way', () => {
  const [level, setting] = board(1, [[3, 0, L.SEESAW, -1]]);
  assert.deepEqual([1, 2, 3].map(() => L.roll(level, setting, 3)[1][0]), [2, 4, 2]);
});

test('levels 1-160: not solved at the start, and the shortest way works', () => {
  for (let number = 1; number <= 160; number++) {
    const level = L.createLevel(number);
    assert.ok(level, `level ${number}`);
    assert.ok(!L.isSolved(level, level.start), `level ${number}`);
    const goal = L.nearest(level, level.start);
    assert.ok(L.isSolved(level, goal), `level ${number}`);
    assert.equal(L.distance(level, level.start, goal), level.taps);
    assert.ok(level.taps >= 1 && level.turnable.length <= 12);
    assert.ok(level.start.every((d, at) => goal[at] === d || level.turnable.includes(at)));
    for (const { from } of level.marbles) for (const [x] of L.roll(level, goal.slice(), from)) assert.ok(x >= 0 && x < L.COLS);
  }
});

test('rolling does not change the setting of the player', () => {
  const level = L.createLevel(25);
  const before = level.start.slice();
  L.run(level, level.start);
  assert.deepEqual(level.start, before);
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(33).start, L.createLevel(33).start);
});
