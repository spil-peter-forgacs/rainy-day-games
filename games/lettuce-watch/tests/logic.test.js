'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('the computer keeps every lettuce in levels 1 to 60, and beyond', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 10, 17, 24, 30, 41, 52, 60, 61, 75]) {
    const end = L.robot(L.createLevel(n));
    assert.ok(end.won && end.lettuces === L.LETTUCES, `level ${n}: ${end.lettuces}`);
  }
});

test('without animals everything is eaten', () => {
  const level = L.createLevel(3);
  const state = L.copy(level.fresh);
  for (let i = 0; i < 30 * 600 && !state.over; i++) { L.startWave(level, state); L.step(level, state, []); }
  assert.ok(state.over && !state.won && state.lettuces === 0);
});

test('paths run cell by cell and nothing can stand on them', () => {
  for (let n = 1; n <= 12; n++) {
    const level = L.createLevel(n);
    level.path.forEach(([x, y], i) => {
      if (i) { const [u, v] = level.path[i - 1]; assert.equal(Math.abs(x - u) + Math.abs(y - v), 1); }
      if (x >= 0 && y >= 0 && x < L.COLS && y < L.ROWS) assert.ok(!L.canStand(level, level.fresh, y * L.COLS + x));
    });
  }
});

test('buying, training and letting go', () => {
  const level = L.createLevel(1);
  const state = L.copy(level.fresh);
  const cell = Array.from({ length: 88 }, (_, c) => c).find((c) => L.canStand(level, state, c));
  assert.ok(L.place(level, state, 0, cell));
  assert.ok(!L.place(level, state, 0, cell), 'taken');
  assert.equal(state.coins, 110);
  assert.ok(L.train(state, state.animals[0]));
  assert.equal(state.coins, 50);
  assert.ok(!L.train(state, state.animals[0]), 'too expensive');
  L.release(state, state.animals[0]);
  assert.equal(state.coins, 50 + 77);
  assert.equal(state.animals.length, 0);
});

test('sprinklers slow snails down', () => {
  const level = L.makeLevel(1, 50);
  const run = (kind) => {
    const state = L.copy(level.fresh);
    if (kind >= 0) state.animals.push({ id: 99, kind, cell: 2 * L.COLS + 3, rank: 0, rest: 0 });
    L.startWave(level, state);
    for (let i = 0; i < 30 * 7; i++) L.step(level, state, []);
    return state.pests[0].d;
  };
  assert.ok(run(1) < run(-1) - 0.5);
});
