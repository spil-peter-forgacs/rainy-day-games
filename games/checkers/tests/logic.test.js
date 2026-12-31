'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const rng = (a) => () => { a = (a * 48271) % 2147483647; return a / 2147483647; };
const ways = (b, who, far, depth) => (depth ? L.moves(b, who, far).reduce((sum, m) => sum + ways(L.play(b, m), -who, far, depth - 1), 0) : 1);

test('as many ways to play as everybody else counts, with both rules', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((d) => ways(L.start(), 1, false, d)), [7, 49, 302, 1469, 7361, 36768]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((d) => ways(L.start(), 1, true, d)), [7, 49, 302, 1469, 7473, 37628]);
});

test('taking is a must, several at once, and a stone becomes a king', () => {
  const b = new Array(64).fill(0);
  b[49] = 1; b[42] = -1; b[28] = -1; b[56 + 7 - 7 + 5] = 1;
  const list = L.moves(b, 1, false);
  assert.deepEqual(list, [{ path: [49, 35, 21], taken: [42, 28] }]);
  const c = new Array(64).fill(0);
  c[10] = 1; c[63] = -1;
  assert.equal(L.play(c, { path: [10, 1], taken: [] })[1], 2);
  const k = new Array(64).fill(0);
  k[56] = 2; k[28] = -1;
  assert.equal(L.moves(k, 1, false)[0].taken.length, 0);
  assert.deepEqual(L.moves(k, 1, true).map((m) => m.path[1]), [21, 14, 7]);
});

test('every rival beats the one before it', () => {
  const random = rng(5);
  const game = (first, second, far) => {
    const paths = [];
    for (;;) {
      const { board, turn, end } = L.replay(paths, far);
      if (end) return end === 'draw' ? 0 : -turn;
      const r = turn > 0 ? first : second;
      paths.push(L.think(board, turn, { ...r, far, depth: Math.min(r.depth, 7), ms: 9000, random }).move.path);
    }
  };
  for (let i = 1; i < L.RIVALS.length; i++) {
    const [weak, strong] = [L.RIVALS[i - 1], L.RIVALS[i]];
    const rounds = i < 3 ? 8 : 3;
    let points = 0;
    for (let g = 0; g < rounds; g++) points += game(strong, weak, g % 2 === 0) - game(weak, strong, g % 2 === 0);
    if (process.env.SHOW) console.log(strong.name, weak.name, points, 'of', rounds * 2);
    assert.ok(points >= 1, `${strong.name} against ${weak.name}: ${points} of ${rounds * 2}`);
  }
});
