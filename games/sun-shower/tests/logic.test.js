'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const empty = () => new Array(L.COLS * L.ROWS).fill(L.NONE);
const at = (row, col) => row * L.COLS + col;
const sky = (...bubbles) => { const b = empty(); for (const [row, col, color] of bubbles) b[at(row, col)] = color; return b; };

test('neighbours are mutual and there are at most six', () => {
  L.NEIGHBOURS.forEach((list, cell) => {
    assert.ok(list.length <= 6);
    for (const n of list) {
      assert.ok(L.NEIGHBOURS[n].includes(cell));
      const [ax, ay] = L.CENTRES[cell];
      const [bx, by] = L.CENTRES[n];
      assert.ok(Math.abs(Math.hypot(ax - bx, ay - by) - 1) < 1e-9);
    }
  });
});

test('a straight shot sticks to the ceiling, or under the first bubble', () => {
  assert.equal(L.trace(empty(), 0).cell, at(0, 4));
  const { cell } = L.trace(sky([0, 4, 0]), 0);
  assert.ok([at(1, 3), at(1, 4)].includes(cell));
});

test('shots bounce off the walls and stay inside', () => {
  const { path } = L.trace(empty(), 1.2);
  assert.ok(path.length > 3);
  for (const [x] of path) assert.ok(x >= 0.499 && x <= L.COLS - 0.499);
});

test('three of a colour pop, two do not', () => {
  const two = L.land(sky([0, 0, 1]), at(0, 1), 1);
  assert.equal(two.popped.length, 0);
  assert.equal(L.count(two.board), 2);
  const three = L.land(sky([0, 0, 1], [0, 1, 1]), at(0, 2), 1);
  assert.equal(three.popped.length, 3);
  assert.equal(L.count(three.board), 0);
});

test('bubbles that lose their hold fall', () => {
  const result = L.land(sky([0, 0, 1], [0, 1, 1], [1, 0, 2], [0, 5, 3]), at(0, 2), 1);
  assert.deepEqual(result.fallen, [at(1, 0)]);
  assert.equal(L.count(result.board), 1);
});

test('the next bubble always has a colour that is still in the sky', () => {
  let state = L.createLevel(20).start;
  for (let i = 0; i < 25 && L.count(state.board) && !L.isTooLow(state.board); i++) {
    assert.ok(state.board.includes(state.now) && state.board.includes(state.next));
    state = L.shoot(state, Math.sin(i * 1.7) * 1.3).state;
  }
});

test('levels are deterministic and every bubble hangs on', () => {
  assert.deepEqual(L.createLevel(42), L.createLevel(42));
  for (const level of [1, 5, 15, 40, 90]) assert.deepEqual(L.loose(L.createLevel(level).start.board), []);
});

test('the built-in route clears levels 1-150 and is long enough', () => {
  for (let level = 1; level <= 150; level++) {
    const { start, route } = L.createLevel(level);
    let state = start;
    for (const move of route) {
      if (move.swap) state = L.swap(state);
      state = L.shoot(state, move.angle).state;
      assert.ok(!L.isTooLow(state.board));
    }
    assert.equal(L.count(state.board), 0, `level ${level}`);
    assert.ok(route.length >= L.shapeOf(level).shots, `level ${level}`);
  }
});
