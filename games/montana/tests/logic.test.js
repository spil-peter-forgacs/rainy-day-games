'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const solves = (table, ranks, route) => {
  for (const at of route) {
    table = L.fill(table, ranks, at);
    assert.ok(table, 'every step must be a legal move');
  }
  return L.isSolved(table, ranks);
};
// Two ranks per suit: cards 0 1 | 2 3 | 4 5 | 6 7, three places per line.
const G = L.GAP;

test('a gap takes the next card of the one before it, and a line starts with its own 2', () => {
  const table = [G, 0, G, 2, 3, G, 1, G, 4, 5, 6, 7];
  assert.equal(L.cardFor(table, 2, 0), 0, 'first place');
  assert.equal(L.cardFor(table, 2, 2), 1, 'after the 2');
  assert.equal(L.cardFor(table, 2, 5), G, 'nothing follows the highest card');
  assert.deepEqual(L.fill(table, 2, 2), [G, 0, 1, 2, 3, G, G, G, 4, 5, 6, 7]);
  assert.equal(L.fill(table, 2, 5), null);
  assert.equal(L.fill(table, 2, 1), null, 'not a gap');
});

test('nothing goes after another gap', () => {
  assert.equal(L.cardFor([G, G, 0, 2, 3, G, 1, G, 4, 5, 6, 7], 2, 1), G);
});

test('a finished table is recognised', () => {
  assert.equal(L.isSolved([0, 1, G, 2, 3, G, 4, 5, G, 6, 7, G], 2), true);
  assert.equal(L.isSolved([0, G, 1, 2, 3, G, 4, 5, G, 6, 7, G], 2), false);
});

test('every deal is complete and its stored solution works', () => {
  assert.equal(L.DEALS, 200);
  for (let level = 1; level <= 420; level++) {
    const { ranks, table, route, fewest, suits } = L.createLevel(level);
    assert.deepEqual([...table].sort((a, b) => a - b), [G, G, G, G, ...Array(4 * ranks).keys()]);
    assert.deepEqual([...suits].sort(), [0, 1, 2, 3]);
    assert.equal(route.length, fewest);
    assert.ok(solves(table, ranks, route), `level ${level}`);
  }
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(42), L.createLevel(42));
});

test('the solver finds solutions, and never one below the stored minimum', () => {
  for (const level of [1, 3, 8, 14, 20]) {
    const { ranks, table, fewest } = L.createLevel(level);
    const search = L.findRoute(table, ranks);
    while (!search.run(5));
    assert.ok(search.route && solves(table, ranks, search.route), `level ${level}`);
    assert.ok(search.route.length >= fewest);
  }
});

test('the solver proves when there is no solution', () => {
  const search = L.findRoute([1, G, 0, 3, G, 2, 5, G, 4, 7, G, 6], 2);
  search.run();
  assert.equal(search.impossible || !!search.route, true);
  const stuck = L.findRoute([1, G, G, 3, G, G, 0, 2, 5, 4, 6, 7], 2);
  stuck.run();
  assert.equal(stuck.impossible, true);
});

test('a reshuffle keeps finished cards and opens a gap after them', () => {
  const { ranks, table, route } = L.createLevel(30);
  let now = table;
  for (const at of route.slice(0, 80)) now = L.fill(now, ranks, at);
  const next = L.reshuffle(now, ranks);
  assert.deepEqual([...next].sort((a, b) => a - b), [...now].sort((a, b) => a - b));
  for (let line = 0; line < 4; line++) {
    let i = line * L.width(ranks);
    while (L.isHome(now, ranks, i)) { assert.equal(next[i], now[i]); i++; }
    assert.equal(next[i], G);
  }
});
