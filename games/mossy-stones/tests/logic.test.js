'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const S = (color, symbol) => color * L.KINDS + symbol;
const O = L.NONE;
// Lays a stone in the middle of a 3 x 3 garden with these neighbours: up, right, down, left.
const middle = (stone, up = O, right = O, down = O, left = O) =>
  L.matches([O, up, O, left, O, right, O, down, O], L.neighboursOf(3, 3), 4, stone);

test('one neighbour has to share the colour or the symbol', () => {
  assert.equal(middle(S(1, 1), S(1, 2)), 1);
  assert.equal(middle(S(1, 1), S(2, 1)), 1);
  assert.equal(middle(S(1, 1), S(2, 2)), 0);
  assert.equal(middle(S(1, 1)), 0, 'a stone cannot lie on its own');
});

test('two neighbours need one match of each kind', () => {
  assert.equal(middle(S(1, 1), S(1, 2), S(3, 1)), 2);
  assert.equal(middle(S(1, 1), S(1, 2), S(1, 3)), 0);
  assert.equal(middle(S(1, 1), S(1, 1), S(1, 3)), 2, 'an equal stone counts as either');
});

test('three neighbours need two and one, four need two and two', () => {
  assert.equal(middle(S(1, 1), S(1, 2), S(1, 3), S(4, 1)), 3);
  assert.equal(middle(S(1, 1), S(1, 2), S(1, 3), S(1, 4)), 0);
  assert.equal(middle(S(1, 1), S(1, 2), S(1, 3), S(4, 1), S(5, 1)), 4);
  assert.equal(middle(S(1, 1), S(1, 2), S(1, 3), S(1, 4), S(5, 1)), 0);
});

test('a taken cell is never free', () => {
  assert.equal(L.matches([S(1, 1), S(1, 2)], L.neighboursOf(2, 1), 0, S(1, 1)), 0);
});

const play = (level, route) => {
  let cells = level.start;
  let points = 0;
  route.forEach((at, i) => {
    const count = L.matches(cells, L.neighboursOf(level.cols, level.rows), at, level.order[i]);
    assert.ok(count > 0, 'every stone must fit');
    points += L.POINTS[count];
    cells = L.lay(cells, at, level.order[i]);
  });
  return points;
};

test('levels 1-120 have two of every stone and can be finished for the stated points', () => {
  for (let level = 1; level <= 120; level++) {
    const garden = L.createLevel(level);
    const count = {};
    for (const stone of garden.start.filter((s) => s !== O).concat(garden.order)) count[stone] = (count[stone] || 0) + 1;
    assert.equal(Object.keys(count).length, garden.colors * garden.symbols);
    assert.ok(Object.values(count).every((n) => n === 2));
    assert.equal(garden.route.length, garden.order.length);
    assert.equal(play(garden, garden.route), garden.points, `level ${level}`);
  }
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(42), L.createLevel(42));
});

test('the solver finishes gardens and reports the right points', () => {
  for (const level of [1, 8, 20]) {
    const garden = L.createLevel(level);
    const search = L.findRoute(garden, garden.start, 0, 16);
    while (!search.run(3));
    assert.ok(search.route, `level ${level}`);
    assert.equal(play(garden, search.route), search.points);
  }
});
