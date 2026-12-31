'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const C = (t) => 'shcd'.indexOf(t[0]) * 13 + 'A23456789TJQK'.indexOf(t[1]);
const game = (piles, cells = [], home = [0, 0, 0, 0]) => ({ piles: Array.from({ length: 8 }, (_, i) => (piles[i] ? piles[i].split(' ').map(C) : [])), cells: [0, 1, 2, 3].map((i) => (cells[i] ? C(cells[i]) : -1)), home });

test('every deal has all cards, and the solver wins it', () => {
  assert.equal(L.DEALS.length, 120);
  for (let n = 1; n <= 40; n++) {
    let g = L.createLevel(n).start;
    assert.equal(new Set(g.piles.flat()).size, 52);
    const way = L.search(g, 20000);
    assert.ok(way, `level ${n}`);
    for (const m of way) { g = L.play(g, m); assert.ok(g); }
    assert.ok(L.isDone(g));
  }
});

test('piles go down in turns of red and black, cells hold one card', () => {
  const g = game(['s8', 'h9', 'c9', 'sK', 'sQ', 'cJ', 'c5', 'c4'], ['h2']);
  assert.ok(L.taken(g, { from: 0, to: 1, n: 1 }));
  assert.equal(L.taken(g, { from: 0, to: 2, n: 1 }), null);
  assert.equal(L.taken(g, { from: 0, to: 'c0', n: 1 }), null);
  assert.ok(L.taken(g, { from: 0, to: 'c1', n: 1 }));
  assert.equal(L.taken(g, { from: 'c0', to: 'h', n: 1 }), null);
});

test('how many cards move at once depends on free cells and empty piles', () => {
  const row = 's8 h7 c6 d5';
  assert.ok(L.taken(game([row, 'h9', 'sK', 'sQ', 'cJ', 'c5', 'c4', 'cT'], ['h2']), { from: 0, to: 1, n: 4 }));
  assert.equal(L.taken(game([row, 'h9', 'sK', 'sQ', 'cJ', 'c5', 'c4', 'cT'], ['h2', 'h3']), { from: 0, to: 1, n: 4 }), null);
  const empty = game([row, 'h9', 'sK', 'sQ', 'cJ', 'c5', 'c4'], ['h2', 'h3']);
  assert.equal(L.room(empty, 1), 6);
  assert.equal(L.room(empty, 7), 3, 'an empty pile does not help to fill itself');
});

test('cards nobody needs any more go home', () => {
  const g = game(['sA', 'h4'], [], [0, 3, 3, 3]);
  assert.deepEqual(L.easyMove(g), { from: 0, to: 'h', n: 1 });
  assert.equal(L.easyMove(game(['h4'], [], [2, 3, 3, 3])), null, 'a black three may still need it');
});
