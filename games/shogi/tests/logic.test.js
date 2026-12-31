'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** Counts all games of so many moves; the numbers are known. */
function count(p, depth) { return depth ? L.moves(p).reduce((n, m) => n + count(L.play(p, m), depth - 1), 0) : 1; }
test('the number of possible games is right', () => {
  assert.deepEqual([1, 2, 3].map((d) => count(L.start(), d)), [30, 900, 25470]);
});

const board = (pieces, hand = [], turn = 1) => { const b = new Array(81).fill(0); for (const [s, d] of pieces) b[s] = d; const hands = [new Array(8).fill(0), new Array(8).fill(0)]; for (const k of hand) hands[0][k]++; return { b, hands, turn }; };
test('taken pieces change sides, promoted ones as what they were', () => {
  const p = board([[4, -8], [76, 8], [40, 7], [31, -9]]);
  const q = L.play(p, L.pack(40, 31));
  assert.equal(q.hands[0][1], 1);
});
test('no second pawn on a file, none on the last row, and no mate with a pawn from the hand', () => {
  const p = board([[4, -8], [76, 8], [45, 1]], [1]);
  const drops = L.moves(p).filter((m) => L.from(m) === L.HAND + 1).map(L.to);
  assert.ok(drops.every((g) => g % 9 !== 0 && g > 8));
  // The king in the corner, shut in: a pawn in front of it would be mate.
  const q = board([[0, -8], [1, -2], [76, 8], [18, 5], [20, 4], [19, 5], [27, 7]], [1, 5]);
  const all = L.moves(q);
  assert.ok(!all.some((m) => L.from(m) === L.HAND + 1 && L.to(m) === 9));
  assert.ok(all.some((m) => L.from(m) === L.HAND + 5 && L.to(m) === 9));
});
test('a knight has to promote where it could not move on', () => {
  const p = board([[4, -8], [76, 8], [27, 3]]);
  const list = L.moves(p).filter((m) => L.from(m) === 27);
  assert.deepEqual(list.map((m) => [L.to(m), L.promo(m)]), [[10, 1]]);
});

test('a better rival wins', () => {
  let better = 0;
  for (let round = 0; round < 2; round++) {
    let seed = 5 + round;
    const luck = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    const states = [L.start()];
    while (states.length < 240 && !L.end(states)) {
      const p = states[states.length - 1];
      const strong = p.turn === (round ? -1 : 1);
      states.push(L.play(p, L.think(p, { ...(strong ? { depth: 3, ms: 9000 } : { ...L.RIVALS[0], ms: 9000 }), luck, past: states.slice(0, -1).slice(-20) }).move));
    }
    const end = L.end(states);
    if (end && end.winner === (round ? -1 : 1)) better++;
  }
  assert.equal(better, 2);
});
