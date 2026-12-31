'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const LEVELS = require('../js/levels.js');

test('logs slide along their line until something is in the way', () => {
  const pieces = L.read('....a.' + '....a.' + '.DD.a.' + '......' + 'bbb...' + '......');
  const state = pieces.map((p) => p.at);
  assert.deepEqual(L.room(pieces, state, 0), [0, 2]);
  assert.deepEqual(L.room(pieces, state, 1), [0, 3]);
  assert.deepEqual(L.room(pieces, state, 2), [0, 3]);
  assert.deepEqual(L.solve(pieces, state), [{ piece: 1, to: 3 }, { piece: 0, to: 4 }]);
});

test('every pond is as many moves deep as it says', () => {
  assert.equal(LEVELS.length, 200);
  assert.equal(new Set(LEVELS.map((l) => l[1])).size, LEVELS.length);
  for (let n = 1; n <= LEVELS.length + 10; n++) {
    const { pieces, start, target } = L.createLevel(n);
    const way = L.solve(pieces, start);
    assert.equal(way.length, target, `pond ${n}`);
    assert.ok(L.isDone(pieces, way.reduce(L.slide, start)));
    assert.equal(L.mapOf(pieces, start).filter((k) => k >= 0).length, pieces.reduce((sum, p) => sum + p.long, 0)); // nothing overlaps
  }
});
