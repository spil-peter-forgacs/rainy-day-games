'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

test('every picture is there twice', () => {
  for (const t of L.TABLES) {
    const s = L.deal(t.pairs, 40, luck(4));
    assert.equal(s.cards.length, t.pairs * 2);
    assert.equal(new Set(s.cards).size, t.pairs);
  }
});

test('a pair stays with who found it, and who finds none lets the other one play', () => {
  const s = L.deal(6, 40, luck(4));
  const mate = s.cards.indexOf(s.cards[0], 1);
  const other = s.cards.findIndex((c, i) => i && c !== s.cards[0]);
  assert.equal(L.flip(s, 0), 'one');
  assert.equal(L.flip(s, 0), '');
  assert.equal(L.flip(s, other), 'none');
  L.close(s);
  assert.deepEqual([s.turn, s.tries, s.points], [1, 1, [0, 0]]);
  L.flip(s, 0);
  assert.equal(L.flip(s, mate), 'pair');
  L.close(s);
  assert.deepEqual([s.turn, s.points], [1, [0, 1]]);
  assert.equal(L.can(s, 0), false);
});

test('a better memory needs fewer turns', () => {
  const need = (memory) => {
    let sum = 0;
    const random = luck(9);
    for (let n = 0; n < 60; n++) {
      const s = L.deal(12, 40, random);
      while (!L.done(s)) { L.flip(s, L.think(s, memory, random), random); if (s.open.length === 2) L.close(s); }
      sum += s.tries;
    }
    return sum / 60;
  };
  const [snail, mouse, owl] = [0.35, 0.68, 0.93].map(need);
  assert.ok(snail > mouse + 2 && mouse > owl + 2, [snail, mouse, owl].join());
  assert.ok(owl > 12 && owl < 30);
});

test('all cards fit on the table', () => {
  for (const n of [12, 20, 24, 30, 42]) for (const [w, h] of [[366, 600], [460, 300]]) { const g = L.grid(n, w, h); assert.ok(g.cols * g.rows >= n && g.cols * g.size <= w + 0.01 && g.rows * g.size <= h + 0.01); }
});
