'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const far = (n) => Array.from({ length: n }, (_, i) => [20 + (i % 6) * 3, 20 + Math.floor(i / 6) * 3]);

test('pictures get more and more pieces, always about as wide as high', () => {
  let last = 0;
  for (let n = 1; n <= 60; n++) {
    const l = L.createLevel(n);
    assert.ok(l.count >= last && l.count <= 108);
    const ratio = (4 / l.cols) / (3 / l.rows);
    assert.ok(ratio > 0.8 && ratio < 1.25, `level ${n}`);
    last = l.count;
    assert.deepEqual(l, L.createLevel(n));
  }
});

test('pieces that lie right beside each other snap and move together', () => {
  const l = L.createLevel(1);
  const s = L.newGame(l, far(12), luck(3));
  s.at[0] = [20, 5];
  s.at[1] = [21.1, 5.12];
  assert.equal(L.drop(l, s, 1), 1);
  assert.deepEqual(s.at[1], [21, 5]);
  assert.deepEqual(L.members(s, 0), [0, 1]);
  L.move(s, 0, 2, 1);
  assert.deepEqual(s.at[1], [23, 6]);
  s.at[2] = [24.1, 6]; // beside piece 1, a little too far to the right
  assert.equal(L.drop(l, s, 2), 1);
  assert.equal(s.at[2][0], 24);
});

test('strangers do not snap', () => {
  const l = L.createLevel(1);
  const s = L.newGame(l, far(12), luck(3));
  s.at[0] = [20, 5];
  s.at[6] = [21, 5];
  assert.equal(L.drop(l, s, 6), 0);
});

test('in its place a piece stays, and the picture is ready when all are there', () => {
  const l = L.createLevel(4);
  const s = L.newGame(l, far(l.count), luck(8));
  for (let i = 0; i < l.count; i++) {
    assert.equal(L.done(s), false);
    const [x, y] = L.home(l, i);
    s.at[i] = [x + 0.1, y - 0.1];
    assert.ok(L.drop(l, s, i) > 0);
    assert.ok(L.fixed(s, i));
    L.move(s, i, 3, 3);
    assert.deepEqual(s.at[i], [x, y]);
  }
  assert.ok(L.done(s));
});
