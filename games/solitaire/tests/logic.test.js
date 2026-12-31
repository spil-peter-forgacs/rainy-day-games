'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const all = (g) => g.stock.concat(g.waste, g.piles.flatMap((p) => p.down.concat(p.up)), g.home.flatMap((n, s) => Array.from({ length: n }, (_, r) => s * 13 + r))).sort((a, b) => a - b);
const card = (rank, suit) => suit * 13 + rank;

test('deals have all cards, laid out as they should be', () => {
  for (const n of [1, 57, 200, 201]) {
    const { start } = L.createLevel(n);
    assert.deepEqual(all(start), Array.from({ length: 52 }, (_, i) => i));
    assert.deepEqual(start.piles.map((p) => [p.down.length, p.up.length]), [0, 1, 2, 3, 4, 5, 6].map((i) => [i, 1]));
    assert.equal(start.stock.length, 24);
  }
});

test('cards go down in turns of red and black, and home from the ace up', () => {
  assert.ok(L.goesOn(card(5, 0), card(6, 1)));
  assert.ok(!L.goesOn(card(5, 0), card(6, 2)));
  assert.ok(!L.goesOn(card(5, 0), card(7, 1)));
  const g = { stock: [], waste: [card(0, 1)], home: [0, 0, 0, 0], piles: Array.from({ length: 7 }, () => ({ down: [], up: [] })) };
  g.piles[0] = { down: [card(3, 3)], up: [card(8, 0), card(7, 1)] };
  g.piles[1] = { down: [], up: [card(9, 1)] };
  assert.equal(L.play(g, { from: 'w', to: 'h0', n: 1 }), null);
  assert.deepEqual(L.play(g, { from: 'w', to: 'h1', n: 1 }).home, [0, 1, 0, 0]);
  const next = L.play(g, { from: 0, to: 1, n: 2 });
  assert.deepEqual(next.piles[1].up, [card(9, 1), card(8, 0), card(7, 1)]);
  assert.deepEqual(next.piles[0], { down: [], up: [card(3, 3)] });
  assert.equal(next.turned, 0);
  assert.equal(L.play(g, { from: 0, to: 2, n: 2 }), null); // only kings on an empty place
});

test('the stock turns over without changing its order', () => {
  let g = L.createLevel(3).start;
  const first = L.play(g, 'draw').waste;
  for (let i = 0; i < 25; i++) g = L.play(g, 'draw');
  assert.equal(g.stock.length, 24);
  assert.deepEqual(L.play(g, 'draw').waste, first);
  assert.equal(L.play(g, 'draw', 3).waste.length, 3);
});

test('every deal can be won, with real moves only', () => {
  for (let n = 1; n <= 200; n += 7) {
    const { start, target } = L.createLevel(n);
    const route = L.search(start, 3000);
    const { game, moves } = L.follow(start, route);
    assert.ok(L.isDone(game), `level ${n}`);
    assert.equal(moves, target);
    assert.deepEqual(all(game), Array.from({ length: 52 }, (_, i) => i));
  }
});
