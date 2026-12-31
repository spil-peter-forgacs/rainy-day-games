'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('every garden has as many pots as sunny spots, and one closed piece of grass', () => {
  for (let n = 1; n <= L.LAST + 150; n++) {
    const level = L.createLevel(n);
    assert.equal(level.start.pots.length, level.sunny.filter(Boolean).length, `level ${n}`);
    assert.ok(!L.isDone(level, level.start));
    for (let c = 0; c < level.near.length; c++) assert.ok(L.walk(level, [], 0, c), `level ${n}`);
  }
});

test('the target is the fewest pushes, and the hints get there', () => {
  for (let n = 1; n <= L.LAST + 100; n += n < 60 ? 3 : 11) {
    const level = L.createLevel(n);
    const solver = L.createSolver(level);
    assert.equal(solver.left(level.start), level.target, `level ${n}`);
    let state = level.start;
    let pushes = 0;
    while (!L.isDone(level, state)) {
      const { steps, way } = solver.best(state);
      for (const w of steps.concat(way)) { state = L.step(level, state, w); assert.ok(state); if (state.pushed >= 0) pushes++; }
    }
    assert.equal(pushes, level.target);
  }
});

test('the mole pushes one pot, never two, and never through a hedge', () => {
  const level = L.createLevel(1);
  const right = level.near.findIndex((near) => near[0] >= 0 && level.near[near[0]][0] < 0);
  const next = level.near[right][0];
  assert.equal(L.step(level, { mole: right, pots: [next] }, 0), null); // hedge behind it
  const wide = L.createLevel(12);
  const a = wide.near.findIndex((n) => n[0] >= 0 && wide.near[n[0]][0] >= 0);
  const b = wide.near[a][0];
  const c = wide.near[b][0];
  assert.deepEqual(L.step(wide, { mole: a, pots: [b] }, 0), { mole: b, pots: [c], pushed: 0 });
  assert.equal(L.step(wide, { mole: a, pots: [b, c] }, 0), null);
});

test('bringing a pot somewhere really gets it there', () => {
  for (const n of [3, 10, 25, 70, 150]) {
    const level = L.createLevel(n);
    level.start.pots.forEach((_, i) => {
      for (const [cell, ways] of L.reach(level, level.start, i)) {
        let state = level.start;
        for (const way of ways) { state = L.step(level, state, way); assert.ok(state); assert.ok(state.pushed < 0 || state.pushed === i); }
        assert.equal(state.pots[i], cell);
      }
    });
  }
});

test('a pot in a corner without sun is noticed', () => {
  const level = L.createLevel(5);
  const solver = L.createSolver(level);
  const corner = level.near.findIndex((near, c) => !level.sunny[c] && (near[0] < 0 || near[1] < 0) && (near[2] < 0 || near[3] < 0));
  const pots = [corner, ...level.start.pots.slice(1).filter((p) => p !== corner)];
  if (pots.length < level.start.pots.length) return;
  const mole = level.near.findIndex((_, c) => !pots.includes(c));
  assert.equal(solver.left({ mole, pots }), -1);
});
