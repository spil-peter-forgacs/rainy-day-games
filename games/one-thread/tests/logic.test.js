'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('which figures can be drawn in one go', () => {
  const house = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3], [2, 4], [3, 4]];
  assert.ok(L.drawable(5, house));
  assert.ok(L.drawable(5, house, 0) && !L.drawable(5, house, 4));
  assert.ok(!L.drawable(4, [[0, 1], [0, 2], [0, 3]]));
  assert.ok(!L.drawable(6, [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 3]]));
});

test('following the hints finishes every level', () => {
  for (let n = 1; n <= 200; n++) {
    const level = L.createLevel(n);
    assert.ok(level, `level ${n}`);
    const way = [];
    while (!L.isDone(level, way)) {
      const p = L.best(level, way);
      assert.ok(p >= 0 && L.canGo(level, way, p), `level ${n}`);
      way.push(p);
      assert.ok(way.length < 99);
    }
    assert.equal(new Set(L.drawn(level, way)).size, level.lines.length);
  }
});

test('no line twice, and it notices a dead end', () => {
  const level = { points: [0, 1, 2, 3].map((x) => ({ x, y: 0 })), lines: [[0, 1], [1, 2], [2, 0], [0, 3]] };
  assert.ok(!L.canGo(level, [0, 1], 0));
  assert.ok(!L.isAlive(level, [0, 3]));
  assert.ok(L.isStuck(level, [0, 3]));
  assert.equal(L.best(level, [0, 3]), -1);
  assert.ok(L.isDone(level, [3, 0, 1, 2, 0]));
});
