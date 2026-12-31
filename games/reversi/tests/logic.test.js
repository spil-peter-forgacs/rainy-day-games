'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const rng = (a) => () => { a = (a * 48271) % 2147483647; return a / 2147483647; };

test('as many ways to play as everybody else counts', () => {
  const ways = (b, who, depth) => {
    if (!depth) return 1;
    const list = L.moves(b, who);
    if (!list.length) return L.moves(b, -who).length ? ways(b, -who, depth - 1) : 1;
    return list.reduce((sum, p) => sum + ways(L.play(b, p, who), -who, depth - 1), 0);
  };
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((d) => ways(L.start(), 1, d)), [4, 12, 56, 244, 1396, 8200]);
});

test('playing turns stones, and somebody who can’t play waits', () => {
  const b = L.play(L.start(), 19, 1);
  assert.equal(L.count(b, 1), 4);
  assert.equal(L.count(b, -1), 1);
  const line = new Array(64).fill(0);
  line[0] = 1; line[1] = -1; line[3] = 1; line[4] = -1;
  assert.equal(L.after(L.play(line, 2, 1), 1), 1); // the other one has no place
});

test('the last stones are counted out exactly', () => {
  const random = rng(4);
  const moves = [];
  for (;;) { const { board, turn } = L.replay(moves); if (board.filter((d) => !d).length <= 7 || !turn) break; const m = L.moves(board, turn); moves.push(m[Math.floor(random() * m.length)]); }
  const { board, turn } = L.replay(moves);
  const best = (b, who) => { if (!who) return 0; const list = L.moves(b, who); return Math.max(...list.map((p) => { const c = L.play(b, p, who); const next = L.after(c, who); return next ? (next === who ? 1 : -1) * best(c, next) : L.count(c, who) - L.count(c, -who); })); };
  const { value } = L.think(board, turn, { depth: 40, ms: 20000, random });
  const lead = best(board, turn);
  assert.equal(value, lead ? Math.sign(lead) * L.WIN + lead : 0);
});

test('every rival beats the one before it', () => {
  const random = rng(11);
  const game = (first, second) => {
    const moves = [];
    for (;;) {
      const { board, turn } = L.replay(moves);
      if (!turn) return Math.sign(L.count(board, 1) - L.count(board, -1));
      const r = turn > 0 ? first : second;
      moves.push(L.think(board, turn, { ...r, depth: Math.min(r.depth, 5), ms: 9000, random }).move);
    }
  };
  for (let i = 1; i < L.RIVALS.length; i++) {
    const [weak, strong] = [L.RIVALS[i - 1], L.RIVALS[i]];
    let points = 0;
    const rounds = i < 4 ? 20 : 5;
    for (let g = 0; g < rounds; g++) points += game(strong, weak) - game(weak, strong);
    if (process.env.SHOW) console.log(strong.name, weak.name, points, 'of', rounds * 2);
    assert.ok(points >= rounds * 0.4, `${strong.name} against ${weak.name}: ${points} of ${rounds * 2}`);
  }
});
