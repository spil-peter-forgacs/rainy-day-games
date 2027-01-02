'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const made = L.DRAWN.length + L.PICKS.length;

test('the gardener’s own program waters every garden and fits into the slots', () => {
  for (let n = 1; n <= made + 15; n++) {
    const level = L.createLevel(n);
    assert.ok(L.run(level, level.program).won, `level ${n}`);
    assert.equal(level.target, L.size(level.program));
    assert.ok(level.wide <= L.WIDE && level.high <= L.HIGH, `size of level ${n}`);
    level.program.forEach((row, r) => {
      assert.ok(row.length <= level.slots[r], `row ${r} of level ${n}`);
      for (const c of row) { assert.ok(level.words.includes(c[0]), `${c} in level ${n}`); assert.ok(c[1] === '.' || level.whens.includes(c[1]), `${c} in level ${n}`); }
    });
  }
});

test('no shorter program does it in the first gardens', () => {
  for (let n = 1; n <= 24; n++) {
    const level = L.createLevel(n);
    assert.equal(L.solve(level, level.target - 1, 150000), null, `level ${n}`);
  }
});

test('the shortest program is found again', () => {
  for (const n of [5, 7, 8, 10, 11]) {
    const level = L.createLevel(n);
    const found = L.solve(level, level.target, 3e6);
    assert.ok(found && L.run(level, found).won, `level ${n}`);
    assert.equal(L.size(found), level.target);
  }
});

test('hedges stop the robot, and rows without an end are noticed', () => {
  const level = L.createLevel(1);
  assert.equal(L.run(level, [['L.', 'F.'], [], []]).over, 'bump');
  assert.equal(L.run(level, [['L.', '@.'], [], []]).over, 'circles');
  assert.equal(L.run(level, [['F.'], [], []]).over, 'end');
  assert.equal(L.run(level, [['A.'], ['A.', 'L.'], []]).over, 'circles');
  assert.equal(L.run(level, [['', 'F.', '', 'F.'], [], []]).over, 'won');
});

test('a recipe comes back to where it was used, and conditions are asked on the spot', () => {
  const level = { cells: { '0,0': '', '1,0': 'r', '2,0': '', '2,1': '' }, start: [0, 0, 1], flowers: ['2,1'], whens: ['r', 'w', 'o'], slots: [4, 2, 0] };
  assert.equal(L.run(level, [['A.', 'R.', 'F.'], ['F.', 'F.'], []]).over, 'won');
  assert.equal(L.run(level, [['Rw', 'F.', '@.'], [], []]).over, 'won');
  assert.equal(L.run(level, [['F.', 'Rr', 'F.'], [], []]).over, 'bump');
  assert.equal(L.run(level, [['Fo', 'Rw', '@.'], [], []]).over, 'won');
});
