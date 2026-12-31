'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('a line slides round and comes back', () => {
  const s = L.solved(3, 2);
  assert.deepEqual(L.move(s, 3, 2, { line: 0, by: 1 }), [2, 0, 1, 3, 4, 5]);
  assert.deepEqual(L.move(s, 3, 2, { line: 3, by: 1 }), [0, 4, 2, 3, 1, 5]);
  assert.deepEqual(L.move(L.move(s, 3, 2, { line: 4, by: 1 }), 3, 2, { line: 4, by: -1 }), s);
});

test('the known way solves every level, and short ones are as short as they say', () => {
  for (let n = 1; n <= 260; n++) {
    const { w, h, start, way, target, exact, path } = L.createLevel(n);
    assert.equal(way.length, target);
    assert.ok(!L.isDone(start));
    assert.ok(L.isDone(way.reduce((s, m) => L.move(s, w, h, m), start)), `level ${n}`);
    if (exact && w * h < 16) assert.equal(L.distance(start, w, h), target, `level ${n}`);
    assert.equal(new Set(path).size, w * h);
    path.slice(1).forEach((p, i) => { const q = path[i]; assert.equal(Math.abs((p % w) - (q % w)) + Math.abs(Math.floor(p / w) - Math.floor(q / w)), 1, `level ${n}`); });
  }
});

test('the hint knows the way after any moves', () => {
  for (let n = 1; n <= 60; n++) {
    const { w, h, start, way } = L.createLevel(n);
    const random = L.rng(n);
    let state = start;
    let route = way;
    for (let i = 0; i < 12; i++) {
      const [m] = L.mixOf(w, h, 1, random);
      state = L.move(state, w, h, m);
      route = L.before(route, L.back(m), w, h);
    }
    assert.ok(L.isDone(route.reduce((s, m) => L.move(s, w, h, m), state)), `level ${n}`);
  }
});
