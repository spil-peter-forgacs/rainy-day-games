'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const row = (cells, direction) => L.move({ cells, cols: cells.length, rows: 1 }, direction);

test('tiles slide and equal neighbours merge once', () => {
  assert.deepEqual(row([1, 1, 1, 1], 'left').cells, [2, 2, 0, 0]);
  assert.deepEqual(row([1, 1, 2, 0], 'left').cells, [2, 2, 0, 0]);
  assert.deepEqual(row([1, 1, 1, 0], 'right').cells, [0, 0, 1, 2]);
  assert.deepEqual(row([1, 0, 0, 1], 'left').cells, [2, 0, 0, 0]);
  assert.equal(row([1, 2, 1, 2], 'left'), null);
});

test('points are the value of the merged tiles', () => {
  assert.equal(row([1, 1, 2, 2], 'left').gained, 4 + 8);
});

test('moves up and down on boards that are not square', () => {
  const board = { cols: 2, rows: 3, cells: [1, 0, 0, 3, 1, 3] };
  assert.deepEqual(L.move(board, 'up').cells, [2, 4, 0, 0, 0, 0]);
  assert.deepEqual(L.move(board, 'down').cells, [0, 0, 0, 0, 2, 4]);
});

test('knows when the game is over', () => {
  assert.equal(L.canMove({ cols: 2, rows: 2, cells: [1, 2, 2, 1] }), false);
  assert.equal(L.canMove({ cols: 2, rows: 2, cells: [1, 2, 1, 3] }), true);
});

test('the same seed gives the same new tile', () => {
  assert.deepEqual(L.spawn([0, 0, 1, 0], 7), L.spawn([0, 0, 1, 0], 7));
});

test('no tile appears or disappears, over full random games on every size', () => {
  const sum = (cells) => cells.reduce((n, value) => n + (value ? 2 ** value : 0), 0);
  for (const [cols, rows] of [[4, 4], [4, 6], [6, 6]]) {
    let game = L.newGame(cols, rows, 99);
    for (let i = 0; L.canMove(game) && i < 3000; i++) {
      const step = L.move(game, L.DIRECTIONS[(i * 7 + (i >> 2)) % 4]);
      if (!step) continue;
      assert.equal(sum(step.cells), sum(game.cells));
      assert.equal(step.slides.length, game.cells.filter(Boolean).length);
      const added = L.spawn(step.cells, game.seed);
      assert.equal(step.cells[added.at], 0);
      game = { ...game, cells: added.cells, seed: added.seed };
    }
  }
});

test('the hint is always a legal move', () => {
  const game = L.newGame(4, 4, 5);
  assert.ok(L.move(game, L.suggest(game, 5)));
  assert.equal(L.suggest({ cols: 2, rows: 2, cells: [1, 2, 2, 1] }, 5), null);
});
