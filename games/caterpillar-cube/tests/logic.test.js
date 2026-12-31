'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('four quarters are a whole turn, and turning everything keeps it whole', () => {
  for (const n of [2, 3]) {
    let c = L.newCube(n);
    assert.equal(c.list.length, n === 2 ? 8 : 26);
    for (let i = 0; i < 4; i++) { c = L.turn(c, [1, 0, 1]); assert.equal(L.solved(c), i === 3); }
    for (let layer = 0; layer < n; layer++) c = L.turn(c, [0, layer, 1]);
    assert.ok(L.solved(c));
  }
  assert.deepEqual(L.quarter([1, 0, 0], 2, 1), [0, 1, 0]);
});

test('six times the same two turns bring everything back', () => {
  let c = L.newCube(3); // right, up, right back, up back: a well known circle of six
  for (let i = 0; i < 6; i++) { assert.equal(L.solved(c), i === 0); for (const m of [[0, 2, -1], [1, 2, -1], [0, 2, 1], [1, 2, 1]]) c = L.turn(c, m); }
  assert.ok(L.solved(c));
});

test('shorten leaves the cube the same', () => {
  const long = [[0, 1, 1], [0, 2, 1], [0, 1, -1], [1, 0, 1], [1, 0, 1], [1, 0, 1], [2, 2, 1], [2, 2, -1]];
  const short = L.shorten(long);
  assert.deepEqual(short, [[0, 2, 1], [1, 0, -1]]);
  assert.deepEqual(long.reduce(L.turn, L.newCube(3)), short.reduce(L.turn, L.newCube(3)));
});

test('all levels are mixed as said and can be solved that way', () => {
  for (let n = 1; n <= 90; n++) {
    const level = L.createLevel(n);
    assert.equal(level.twists.length, level.target);
    assert.ok(!L.solved(level.cube), `level ${n}`);
    let { cube } = level;
    let path = level.twists;
    let moves = 0;
    while (!L.solved(cube) && moves < 30) { const [m] = n % 10 ? L.shorten(path).reverse().map(L.back) : L.advise(cube, path); cube = L.turn(cube, m); path = path.concat([m]); moves++; }
    assert.ok(L.solved(cube) && moves <= level.target, `level ${n}: ${moves} of ${level.target}`);
  }
});
