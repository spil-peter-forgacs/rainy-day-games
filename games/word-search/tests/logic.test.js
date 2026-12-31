'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const THEMES = require('../js/themes.js');

test('themes have enough plain words', () => {
  assert.ok(THEMES.length >= 30);
  for (const t of THEMES) { assert.ok(t.words.length >= 11 && t.words.filter((w) => w.length <= 7).length >= 6, t.name); assert.ok(t.words.every((w) => /^[a-z]{4,12}$/.test(w)), t.name); assert.equal(new Set(t.words).size, t.words.length, t.name); }
});

test('every word of every level is there exactly once', () => {
  for (let n = 1; n <= 80; n++) {
    const l = L.createLevel(n);
    assert.equal(l.letters.length, l.size * l.size);
    assert.ok(l.letters.every((c) => /^[A-Z]$/.test(c)));
    assert.ok(l.words.length >= 5, `level ${n}`);
    l.words.forEach((w, i) => { assert.equal(L.match(l, L.cellsOf(l, w)), i); assert.equal(L.match(l, L.cellsOf(l, w).reverse()), i); assert.equal(L.times(l.letters, l.size, w.word), 1); });
    assert.deepEqual(l, L.createLevel(n));
  }
});

test('a finger that is a little off still draws a straight line', () => {
  assert.deepEqual(L.line(8, 0, 4), [0, 1, 2, 3, 4]);
  assert.deepEqual(L.line(8, 0, 8 + 4), [0, 1, 2, 3, 4]);
  assert.deepEqual(L.line(8, 0, 3 * 8 + 3), [0, 9, 18, 27]);
  assert.deepEqual(L.line(8, 10, 10), [10]);
  assert.deepEqual(L.line(8, 7, 5 * 8 + 2), [7, 14, 21, 28, 35, 42]);
});
