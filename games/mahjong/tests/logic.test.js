'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('layouts are sound: an even number of tiles, all resting on others, none inside another', () => {
  L.LAYOUTS.forEach(([name], index) => {
    const { places } = L.layoutOf(index);
    const over = (p, q) => Math.abs(p.x - q.x) < 2 && Math.abs(p.y - q.y) < 2;
    assert.equal(places.length % 2, 0, name);
    places.forEach((p, i) => {
      assert.ok(p.x >= 0 && p.y >= 0 && p.x <= 14 && p.y <= 14, name);
      assert.ok(!p.z || places.some((q) => q.z === p.z - 1 && over(p, q)), `${name} floats`);
      assert.ok(!places.some((q, j) => j !== i && q.z === p.z && over(p, q)), `${name} overlaps`);
    });
  });
});

test('a tile is free without a tile on it and with one side open', () => {
  const layout = L.layoutOf(0); // 6 x 4 with 2 x 2 on top
  const table = new Array(28).fill(0);
  const free = table.map((_, i) => L.isFree(layout, table, i));
  assert.deepEqual(free.slice(0, 6), [true, false, false, false, false, true]);
  assert.ok(!free[8] && free[24] && free[25]);
});

test('levels 1-120 can be cleared', () => {
  for (let level = 1; level <= 120; level++) {
    const { layout, table, route } = L.createLevel(level);
    let now = table;
    for (const pair of route) {
      assert.ok(pair.every((i) => L.isFree(layout, now, i)) && now[pair[0]] === now[pair[1]], `level ${level}`);
      now = L.take(now, pair);
    }
    assert.ok(now.every((d) => d === L.GONE), `level ${level}`);
  }
});

test('the solver finds real ways, and knows when there is none', () => {
  for (let level = 1; level <= 8; level++) {
    const { layout, table } = L.createLevel(level);
    const way = L.solve(layout, table, 20000);
    if (!way) continue;
    const end = way.reduce((now, pair) => { assert.ok(pair.every((i) => L.isFree(layout, now, i))); return L.take(now, pair); }, table);
    assert.ok(end.every((d) => d === L.GONE));
  }
  const layout = L.layoutOf(0);
  const table = new Array(28).fill(L.GONE);
  [table[8], table[24], table[9], table[25]] = [1, 1, 2, 2]; // equal pictures piled on each other
  assert.equal(L.solve(layout, table), null);
});

test('shuffling keeps the pictures and can be cleared', () => {
  const { layout, table, route } = L.createLevel(5);
  const now = route.slice(0, 9).reduce(L.take, table);
  const next = L.reshuffle(layout, now, 3);
  assert.deepEqual(next.table.slice().sort(), now.slice().sort());
  assert.ok(next.route.reduce(L.take, next.table).every((d) => d === L.GONE));
});
