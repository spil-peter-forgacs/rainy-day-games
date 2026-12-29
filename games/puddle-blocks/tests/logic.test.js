'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const clears = (board, route) => {
  for (const [x, y] of route) {
    board = L.tap(board, x, y);
    assert.ok(board, 'every step must be a legal tap');
  }
  return board.length === 0;
};

test('a tap removes the whole group, blocks fall and empty columns close up', () => {
  assert.deepEqual(L.tap([[0, 0, 1], [0], [2]], 0, 0), [[1], [2]]);
});

test('single blocks and gaps cannot be tapped', () => {
  assert.equal(L.tap([[0, 1]], 0, 0), null);
  assert.equal(L.tap([[0, 1]], 3, 3), null);
});

test('diagonal neighbours are not connected', () => {
  assert.equal(L.groupAt([[0, 1], [1, 0]], 0, 0).length, 1);
});

test('recognises stuck and hopeless boards', () => {
  assert.equal(L.hasMoves([[0, 1], [1, 0]]), false);
  assert.equal(L.isHopeless([[0, 0, 1]]), true);
  assert.equal(L.isHopeless([[0, 0, 1, 1]]), false);
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(42), L.createLevel(42));
});

test('levels 1-300 are full rectangles and their built-in route clears them', () => {
  for (let level = 1; level <= 300; level++) {
    const { cols, rows, colors } = L.shapeOf(level);
    const { board, route } = L.createLevel(level);
    assert.equal(board.length, cols);
    assert.ok(board.every((col) => col.length === rows));
    assert.equal(new Set(board.flat()).size, colors);
    assert.ok(clears(board, route), `level ${level}`);
  }
});

test('routes found by the solver clear the board', () => {
  for (const level of [1, 5, 12, 25, 50]) {
    const { board } = L.createLevel(level);
    const search = L.findRoute(board, 15);
    while (!search.run(2));
    assert.ok(search.route && clears(board, search.route), `level ${level}`);
  }
});
