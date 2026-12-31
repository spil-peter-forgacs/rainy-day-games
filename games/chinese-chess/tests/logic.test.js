'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** Counts all games of so many moves; the numbers are known. */
function count(p, depth) { return depth ? L.moves(p).reduce((n, m) => n + count(L.play(p, m), depth - 1), 0) : 1; }
test('the number of possible games is right', () => {
  assert.deepEqual([1, 2, 3].map((d) => count(L.start(), d)), [44, 1920, 79666]);
});

const board = (pieces, turn = 1) => { const b = new Array(90).fill(0); for (const [s, d] of pieces) b[s] = d; return { b, turn, quiet: 0 }; };
test('generals never face each other on an open file', () => {
  const p = board([[4, -7], [85, 7], [49, 6]]); // a chariot between them may only move along the file
  assert.ok(L.moves(p).filter((m) => L.from(m) === 49).every((m) => L.to(m) % 9 === 4));
});
test('a cannon takes over exactly one piece, and a blocked horse stays', () => {
  const p = board([[3, -7], [86, 7], [72, 5], [45, 1], [27, -1], [0, -6], [76, 4], [67, 1]]);
  const goals = (s) => L.moves(p).filter((m) => L.from(m) === s).map(L.to);
  assert.ok(goals(72).includes(27) && !goals(72).includes(0) && !goals(72).includes(36));
  assert.ok(!goals(76).includes(57) && !goals(76).includes(59) && goals(76).includes(65));
});
test('who has no move left loses, and endless check is not allowed', () => {
  assert.deepEqual(L.end([board([[3, -7], [85, 7], [21, 1]], -1)]), { winner: 1, why: 'no moves left' });
  const a = board([[4, -7], [84, 7], [13, 6]], -1);
  assert.notEqual(L.danger(a), -1);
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
