'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('answers count every umbrella once', () => {
  assert.deepEqual(L.answer([0, 1, 2, 3], [0, 1, 2, 3]), [4, 0]);
  assert.deepEqual(L.answer([0, 1, 2, 3], [3, 2, 1, 0]), [0, 4]);
  assert.deepEqual(L.answer([0, 0, 1, 2], [0, 3, 0, 0]), [1, 1]);
  assert.deepEqual(L.answer([1, 2, 3, 4], [1, 1, 1, 1]), [1, 0]);
  assert.deepEqual(L.answer([2, 2, 5], [5, 2, 2]), [1, 2]);
});

test('levels 1-150: the code follows the rules and the computer cracks it in time', () => {
  for (let k = 1; k <= 150; k++) {
    const level = L.createLevel(k);
    assert.equal(level.code.length, level.length);
    assert.ok(level.code.every((c) => c >= 0 && c < level.colors));
    if (!level.twice) assert.equal(new Set(level.code).size, level.length);
    assert.ok(L.computer(level) < L.ROWS, `level ${k}`);
  }
});

test('hints only suggest codes that are still possible', () => {
  const level = L.createLevel(30);
  const tries = [];
  for (let i = 0; i < 4; i++) {
    const guess = L.bestGuess(level, tries);
    if (tries.length) assert.ok(L.possible(level, tries).some((code) => String(code) === String(guess)));
    tries.push({ guess, answer: L.answer(level.code, guess) });
    assert.ok(L.possible(level, tries).some((code) => String(code) === String(level.code)));
  }
});
