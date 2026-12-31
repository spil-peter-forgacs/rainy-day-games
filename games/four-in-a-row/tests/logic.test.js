'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const rng = (a) => () => { a = (a * 48271) % 2147483647; return a / 2147483647; };

test('fours in every direction', () => {
  assert.equal(L.FOURS.length, 69);
  for (const four of L.FOURS) { const b = new Array(42).fill(0); for (const p of four) b[p] = -1; assert.deepEqual(L.winning(b).sort(), four.slice().sort()); assert.equal(L.status(b), 'won'); }
  assert.equal(L.status(L.replay([3, 3, 3])), '');
});

test('the computer wins at once and stops the other from winning', () => {
  const random = rng(5);
  assert.equal(L.think(L.replay([0, 6, 0, 6, 0, 5]), 1, { depth: 1, random }).move, 0);
  for (const depth of [2, 4, 6]) assert.equal(L.think(L.replay([0, 6, 0, 6, 0]), -1, { depth, random }).move, 0);
  // Two in the middle with both sides free: the other one has to act now.
  assert.ok([1, 4].includes(L.think(L.replay([2, 2, 3]), -1, { depth: 6, ms: 5000, random }).move));
});

test('every rival beats the one before it', () => {
  const random = rng(11);
  const play = (first, second) => {
    const moves = [];
    for (;;) {
      const b = L.replay(moves);
      const end = L.status(b);
      if (end) return end === 'draw' ? 0 : moves.length % 2 ? 1 : -1;
      const { depth, slip } = moves.length % 2 ? second : first;
      moves.push(L.think(b, moves.length % 2 ? -1 : 1, { depth: Math.min(depth, 8), slip, ms: 4000, random }).move);
    }
  };
  for (let i = 1; i < L.RIVALS.length; i++) {
    const [weak, strong] = [L.RIVALS[i - 1], L.RIVALS[i]];
    let points = 0;
    for (let g = 0; g < 10; g++) points += play(strong, weak) - play(weak, strong);
    assert.ok(points >= 4, `${strong.name} against ${weak.name}: ${points} of 20`);
  }
});
