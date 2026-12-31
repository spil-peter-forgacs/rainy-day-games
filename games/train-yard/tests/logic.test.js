'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('wagons keep their order, and full tracks take no more', () => {
  const level = { room: [3, 3, 2], goal: [1, 2], pull: 2 };
  assert.deepEqual(L.shunt(level, [[1], [2, 3, 4], []], 1, 0, 2), [[1, 3, 4], [2], []]);
  assert.equal(L.shunt(level, [[1], [2, 3, 4], []], 1, 2, 3), null); // too heavy
  assert.equal(L.shunt(level, [[1, 5], [2, 3, 4], []], 1, 0, 2), null); // too long
  assert.equal(L.shunt(level, [[1], [2], []], 1, 0, 2), null);
  assert.equal(L.shunt(level, [[1], [2], []], 1, 1, 1), null);
  assert.ok(L.isDone(level, [[1, 2], [5], []]));
  assert.ok(!L.isDone(level, [[1, 2, 5], [], []]));
});

test('every yard can be sorted in exactly as many moves as it says', () => {
  for (let n = 1; n <= L.LAST; n += n < 40 ? 3 : 23) {
    const level = L.createLevel(n);
    assert.ok(!L.isDone(level, level.start), `level ${n}`);
    level.start.forEach((t, i) => assert.ok(t.length <= level.room[i]));
    const route = L.solve(level, level.start);
    assert.equal(route.length, level.target, `level ${n}`);
    let tracks = level.start;
    for (const [from, to, k] of route) tracks = L.shunt(level, tracks, from, to, k);
    assert.ok(L.isDone(level, tracks));
  }
});

test('after the last yard they come back with other cargo', () => {
  const [a, b] = [L.createLevel(3), L.createLevel(L.LAST + 3)];
  assert.equal(a.target, b.target);
  assert.notDeepEqual(a.goal, b.goal);
});
