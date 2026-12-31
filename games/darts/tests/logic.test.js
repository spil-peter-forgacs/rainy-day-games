'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

function luck(seed) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

test('every field of the board counts what it says', () => {
  for (const number of L.ORDER) for (const times of [1, 2, 3]) assert.equal(L.scoreAt(...L.middleOf(number, times)).points, number * times);
  assert.equal(L.scoreAt(0, 0).points, 50);
  assert.equal(L.scoreAt(...L.middleOf(25, 1)).points, 25);
  assert.equal(L.scoreAt(0, -1.01).points, 0);
  assert.equal(L.scoreAt(0, -0.8).name, '20');
  assert.equal(L.scoreAt(0.8, 0).number, 6);
  assert.equal(L.scoreAt(0, 0.8).number, 3);
  assert.equal(L.scoreAt(-0.8, 0).number, 11);
});

test('three darts, then the other one; too much counts for nothing', () => {
  let state = { ...L.newGame(0), left: [40, 101], begin: 40 };
  let result = L.throwDart(state, ...L.middleOf(10, 1));
  assert.deepEqual([result.state.left[0], result.next], [30, false]);
  result = L.throwDart(result.state, ...L.middleOf(20, 3));
  assert.ok(result.bust && result.next);
  assert.equal(result.state.left[0], 40);
  state = L.clear(result.state);
  assert.deepEqual([state.turn, state.darts.length, state.begin], [1, 0, 101]);
  result = L.throwDart({ ...state, left: [40, 20] }, ...L.middleOf(20, 1));
  assert.ok(result.won && result.state.over);
});

test('good advice: following the aim always gets to zero', () => {
  for (const careful of [true, false]) for (let left = 1; left <= 501; left++) {
    let now = left;
    let darts = 0;
    while (now > 0) { const { number, times } = L.aimFor(now, careful); now -= number * times; darts++; assert.ok(now >= 0 && darts < 40, `${left}`); }
  }
});

test('rivals finish, and better ones need fewer darts for a point', () => {
  const speed = L.RIVALS.map((_, level) => {
    let darts = 0;
    for (let g = 1; g <= 12; g++) {
      const random = luck(g * 97 + level);
      let state = { ...L.newGame(level), turn: 1 };
      while (!state.over) {
        const { state: next, next: done } = L.throwDart(state, ...L.rivalThrow(state, random));
        state = done ? { ...L.clear(next), turn: 1, begin: next.left[1] } : next;
        assert.ok(++darts < 6000);
      }
    }
    return darts / 12 / L.START[level];
  });
  for (let i = 1; i < speed.length; i++) assert.ok(speed[i] < speed[i - 1], speed.join(' '));
});
