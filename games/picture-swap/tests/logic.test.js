'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('levels are the same every time and grow', () => {
  let last = 0;
  for (let n = 1; n <= 200; n++) {
    const level = L.createLevel(n);
    assert.deepEqual(level, L.createLevel(n));
    assert.ok(!L.isDone(level.start));
    assert.deepEqual(level.start.at.slice().sort((a, b) => a - b), level.start.at.map((_, i) => i));
    assert.ok(level.w * level.h >= last);
    last = level.w * level.h;
    assert.equal(level.start.turn.some(Boolean), level.turned);
  }
});

test('following the hints takes exactly the fewest moves', () => {
  for (let n = 1; n <= 60; n++) {
    let { start: state } = L.createLevel(n);
    let moves = 0;
    while (!L.isDone(state)) {
      const { a, b } = L.best(state);
      const before = L.fewest(state);
      state = b === undefined ? L.rotate(state, a) : L.swap(state, a, b);
      assert.equal(L.fewest(state), before - 1);
      moves++;
    }
    assert.equal(moves, L.createLevel(n).target);
  }
});

test('no swap does better than the proven minimum says', () => {
  const { start } = L.createLevel(1);
  const least = L.fewest(start);
  for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) assert.ok(L.fewest(L.swap(start, a, b)) >= least - 1);
});

test('tiles fit when they are neighbours in the picture too', () => {
  const state = { at: [1, 2, 0, 3], turn: [0, 0, 0, 0] };
  assert.ok(!L.fits(state, 2, 0, 1)); // 1 ends a row, 2 begins the next one
  assert.ok(L.fits({ at: [2, 3, 0, 1], turn: [0, 0, 0, 0] }, 2, 0, 1));
  assert.ok(!L.fits({ at: [2, 3, 0, 1], turn: [0, 1, 0, 0] }, 2, 0, 1));
  assert.ok(L.fits({ at: [0, 1, 2, 3], turn: [0, 0, 0, 0] }, 2, 1, 3));
});
