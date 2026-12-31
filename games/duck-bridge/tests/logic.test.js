'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('the beaver’s bridge holds in every level, and only uses what is allowed', () => {
  for (let n = 1; n <= L.LEVELS(); n++) {
    const level = L.createLevel(n);
    level.best.forEach((b, i) => assert.equal(L.allowed(level, level.best.slice(0, i), b), '', `level ${n}: ${b}`));
    assert.ok(L.test(level, level.best).won, `level ${n}`);
    assert.equal(level.target, L.cost(level.best));
  }
});

test('without a bridge everybody would get wet, and nobody has to swim after the first', () => {
  const level = L.createLevel(4);
  const { won, s } = L.test(level, []);
  assert.equal(won, false);
  assert.ok(s.walkers[0].wet);
  assert.ok(s.walkers[s.walkers.length - 1].x <= 0.1);
});

test('planks alone fold in the middle, triangles hold', () => {
  const level = L.makeLevel(4, 0, [], [], ['duckling', 'duckling', 'duckling']);
  const flat = [[0, 0, 2, 0, L.PLANK], [2, 0, 4, 0, L.PLANK]];
  assert.equal(L.test(level, flat).won, false);
  assert.equal(L.test(level, flat.concat([[0, -1, 2, 0, L.STRUT], [4, -1, 2, 0, L.STRUT]])).won, true);
  assert.equal(L.test(level, flat.concat([[0, -1, 2, 0, L.ROPE], [4, -1, 2, 0, L.ROPE]])).won, false, 'ropes can’t push');
});

test('beams have a longest size and stay out of the ground', () => {
  const level = L.makeLevel(6, 0, [{ x: 3, w: 1, top: 0 }], [], ['duckling']);
  assert.equal(L.allowed(level, [], [0, 0, 2, 0, L.PLANK]), '');
  assert.equal(L.allowed(level, [], [0, 0, 3, 0, L.PLANK]), 'long');
  assert.equal(L.allowed(level, [], [0, 0, 3, 0, L.ROPE]), '');
  assert.equal(L.allowed(level, [], [2, -1, 3, -1, L.STRUT]), 'ground');
  assert.equal(L.allowed(level, [], [0, 0, 1, 2, L.PLANK]), 'steep');
  assert.equal(L.allowed(level, [], [0, 0, 2, -1, L.PLANK]), 'low');
  assert.equal(L.allowed(level, [[0, 0, 2, 0, 0]], [2, 0, 0, 0, 1]), 'there');
});

test('the price follows the length', () => {
  assert.equal(L.cost([[0, 0, 2, 0, L.PLANK], [0, 0, 2, 0, L.STRUT], [0, 0, 5, 0, L.ROPE]]), 12 + 8 + 10);
  assert.equal(L.priceOf([0, 0, 1, 1, L.STRUT]), 6);
});
