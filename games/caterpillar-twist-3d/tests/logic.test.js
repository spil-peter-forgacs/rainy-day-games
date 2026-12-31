'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('belts go round the box and come back', () => {
  for (const dims of [[2, 2, 2], [3, 2, 2], [4, 3, 2]]) {
    const box = L.boxOf(dims);
    assert.equal(box.cells.length, 2 * (dims[0] * dims[1] + dims[1] * dims[2] + dims[0] * dims[2]));
    box.belts.forEach((list, axis) => list.forEach((belt) => assert.equal(belt.length, 2 * (dims[(axis + 1) % 3] + dims[(axis + 2) % 3]))));
    // One step and one back is the same place again.
    box.cells.forEach((_, c) => { for (let d = 0; d < 6; d++) { const go = box.next[c][d]; if (go) assert.deepEqual(box.next[go[0]][L.back(go[1])], [c, L.back(d)]); } });
  }
});

test('a belt slid all the way round is as before, also in small steps and backwards', () => {
  const { dims, state } = L.createLevel(20);
  const n = L.boxOf(dims).belts[1][0].length;
  let s = state;
  for (let i = 0; i < n; i++) s = L.slide(dims, s, [1, 0, 1]);
  assert.deepEqual(s, state);
  assert.deepEqual(L.slide(dims, L.slide(dims, state, [2, 0, 3]), [2, 0, -3]), state);
  assert.deepEqual(L.slide(dims, L.slide(dims, state, [0, 1, 1]), [0, 1, 2]), L.slide(dims, state, [0, 1, 3]));
});

test('turning the whole box keeps the caterpillar whole', () => {
  const level = L.createLevel(5);
  let s = level.mix.slice().reverse().reduce((a, [x, l, by]) => L.slide(level.dims, a, [x, l, -by]), level.state);
  assert.ok(L.solved(level.dims, s));
  for (let layer = 0; layer < level.dims[1]; layer++) s = L.slide(level.dims, s, [1, layer, 1]);
  // Only the belts moved, not top and bottom, so it is whole when it lies on belts alone.
  assert.equal(L.trace(level.dims, s).length === level.long, L.solved(level.dims, s));
});

test('all levels are broken, and the way back makes them whole', () => {
  for (let n = 1; n <= 120; n++) {
    const level = L.createLevel(n);
    assert.ok(!L.solved(level.dims, level.state), `level ${n}`);
    assert.equal(level.mix.length, level.target);
    assert.equal(L.lengthOf(level.state), level.long);
    let { state } = level;
    let path = level.mix;
    let moves = 0;
    while (!L.solved(level.dims, state) && moves < 20) { const [m] = n % 8 ? L.shorten(level.dims, path).reverse().map(([a, l, by]) => [a, l, -by]) : L.advise(level.dims, state, path); state = L.slide(level.dims, state, m); path = path.concat([m]); moves++; }
    assert.ok(L.solved(level.dims, state) && moves <= level.target, `level ${n}: ${moves} of ${level.target}`);
    if (process.env.SHOW && n % 6 === 1) console.log(n, level.dims.join('x'), 'long', level.long, 'slides', level.target);
  }
});
