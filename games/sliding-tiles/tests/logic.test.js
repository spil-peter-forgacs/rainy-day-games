'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('every level can be sorted and the solver does it', () => {
  for (let n = 1; n <= 200; n += n < 30 ? 1 : 6) {
    const level = L.createLevel(n);
    assert.deepEqual(level, L.createLevel(n));
    assert.ok(!L.isDone(level.start) && L.isSolvable(level, level.start), `level ${n}`);
    let cells = level.start;
    for (const c of L.solve(level, cells)) { cells = L.slide(level, cells, c); assert.ok(cells); }
    assert.ok(L.isDone(cells), `level ${n}`);
  }
});

test('two swapped tiles can never be sorted', () => {
  const level = { w: 4, h: 4 };
  const cells = Array.from({ length: 16 }, (_, i) => i);
  assert.ok(L.isSolvable(level, cells));
  [cells[13], cells[14]] = [14, 13];
  assert.ok(!L.isSolvable(level, cells));
});

test('a whole row slides at once, other tiles stay', () => {
  const level = { w: 3, h: 3 };
  const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(L.slide(level, cells, 6), [0, 1, 2, 3, 4, 5, 8, 6, 7]);
  assert.deepEqual(L.slide(level, cells, 2), [0, 1, 8, 3, 4, 2, 6, 7, 5]);
  assert.equal(L.slide(level, cells, 4), null);
  assert.equal(L.slide(level, cells, 8), null);
});

test('3 x 3 is solved in the shortest way', () => {
  // The hardest orders of all need exactly 31 steps.
  const level = { w: 3, h: 3 };
  const hard = [8, 6, 7, 2, 5, 4, 3, 0, 1].map((t) => (t === 0 ? 8 : t - 1));
  assert.ok(L.isSolvable(level, hard));
  assert.equal(L.solve(level, hard).length, 31);
});
