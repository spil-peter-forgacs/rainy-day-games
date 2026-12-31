'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const { THINGS } = require('../../../shared/scenery.js');

test('there is a drawing of every animal', () => {
  assert.deepEqual(L.ANIMALS.filter((name) => !THINGS[name]), []);
});

test('every line is in the grid exactly once', () => {
  for (let n = 1; n <= 250; n++) {
    const { w, h, grid, lines } = L.createLevel(n);
    assert.equal(grid.length, w * h);
    assert.ok(grid.every((a) => a >= 0), `level ${n}`);
    for (const { animals, cells } of lines) {
      const found = L.places(grid, w, h, animals);
      assert.equal(found.length, 1, `level ${n}: ${animals}`);
      assert.deepEqual(found[0], cells);
    }
    assert.equal(new Set(lines.map((l) => l.animals.join())).size, lines.length);
  }
});

test('a finger draws straight lines and finds them from both ends', () => {
  assert.deepEqual(L.between(5, 6, 6, 3.2, 1.3), [6, 7, 8]);
  assert.deepEqual(L.between(5, 6, 0, 3, 2.4), [0, 6, 12, 18]);
  assert.deepEqual(L.between(5, 6, 4, -3, 0), [4, 3, 2, 1, 0]);
  assert.deepEqual(L.between(5, 6, 7, 2.2, 1.1), [7]);
  const level = L.createLevel(12);
  level.lines.forEach((line, i) => {
    assert.equal(L.match(level, line.cells), i);
    assert.equal(L.match(level, line.cells.slice().reverse()), i);
    assert.equal(L.match(level, line.cells.slice(1)), -1);
    const end = line.cells[line.cells.length - 1];
    assert.deepEqual(L.between(level.w, level.h, line.cells[0], end % level.w, Math.floor(end / level.w)), line.cells);
  });
});
