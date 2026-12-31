'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('every deal has 104 cards of one, two or four suits', () => {
  assert.equal(L.DEALS.length, 80);
  for (let n = 1; n <= 80; n++) {
    const l = L.createLevel(n);
    const all = l.start.piles.flatMap((p) => p.down.concat(p.up)).concat(l.start.stock.flat());
    assert.equal(new Set(all).size, 104);
    assert.equal(new Set(l.faces.map(L.suitOf)).size, l.suits);
    for (let f = 0; f < 13; f++) assert.equal(l.faces.filter((x) => L.rankOf(x) === f).length, 8);
  }
  assert.ok(L.DEALS.slice(0, 8).every((d) => d[0] === 1));
});

test('the solver wins the deals it was chosen for', () => {
  for (const n of [1, 2, 3, 5, 9, 10, 14, 25]) {
    const l = L.createLevel(n);
    const way = l.search(l.start, l.suits === 4 ? 110000 : 40000);
    assert.equal(way.length, l.target, `level ${n}`);
    let g = l.start;
    for (const m of way) { g = l.play(g, m); assert.ok(g); }
    assert.ok(L.isDone(g));
  }
});

test('any suit may be laid on, only one suit moves together, full rows leave', () => {
  const faces = Array.from({ length: 104 }, (_, i) => i % 52);
  const R = L.rules(faces);
  const pile = (...up) => ({ down: [], up });
  const g = { piles: [pile(8, 7), pile(13 + 9), pile(13 + 8, 7 + 52), pile(9 + 52), ...Array.from({ length: 6 }, () => pile(12))], stock: [], home: [] };
  assert.ok(R.taken(g, { from: 0, to: 1, n: 2 }));
  assert.equal(R.taken(g, { from: 2, to: 3, n: 2 }), null);
  assert.ok(R.taken(g, { from: 2, to: 0, n: 1 }) === null);
  const long = { piles: [{ down: [30], up: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1] }, { down: [40], up: [0] }, ...Array.from({ length: 8 }, () => pile(25))], stock: [], home: [] };
  const next = R.play(long, { from: 1, to: 0, n: 1 });
  assert.equal(next.home.length, 1);
  assert.deepEqual([next.piles[0].up, next.piles[1].up], [[30], [40]]);
});

test('dealing needs a card on every pile', () => {
  const l = L.createLevel(1);
  const next = l.play(l.start, 'deal');
  assert.equal(next.stock.length, 4);
  const hole = L.copy(l.start);
  hole.piles[3] = { down: [], up: [] };
  assert.equal(l.play(hole, 'deal'), null);
});
