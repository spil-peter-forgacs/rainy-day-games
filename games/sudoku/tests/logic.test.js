'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const isRight = (layout, grid) => layout.units.every((unit) => new Set(unit.map((c) => grid[c])).size === layout.n);

/** Counts solutions by trying, to check the reasoning independently. Stops at two. */
function count(layout, start) {
  const cand = L.candidates(layout, start);
  let best = -1;
  for (let c = 0; c < start.length; c++) {
    if (start[c]) continue;
    const k = L.digits(cand[c]).length;
    if (!k) return 0;
    if (best < 0 || k < L.digits(cand[best]).length) best = c;
  }
  if (best < 0) return 1;
  let found = 0;
  for (const v of L.digits(cand[best])) {
    const next = start.slice();
    next[best] = v;
    found += count(layout, next);
    if (found > 1) break;
  }
  return found;
}

test('levels 1-262 are right, and reasoning solves them', () => {
  for (let level = 1; level <= 262; level++) {
    const { layout, grid, solution, hardest } = L.createLevel(level);
    assert.equal(layout.units.length, 3 * layout.n);
    assert.ok(layout.units.every((unit) => unit.length === layout.n), `boxes of level ${level}`);
    assert.ok(isRight(layout, solution), `level ${level}`);
    assert.ok(grid.every((v, c) => !v || v === solution[c]));
    const solved = L.solve(layout, grid);
    assert.deepEqual(solved && solved.grid, solution, `level ${level}`);
    assert.ok(hardest <= L.shapeOf(level).hardest);
  }
});

test('there is exactly one solution', () => {
  for (const level of [1, 6, 12, 25, 40, 60, 75, 100, 135]) {
    const { layout, grid } = L.createLevel(level);
    assert.equal(count(layout, grid), 1, `level ${level}`);
  }
});

test('puddles hold together', () => {
  for (const level of [6, 9, 12, 45, 90]) {
    const { layout, puddles } = L.createLevel(level);
    assert.ok(puddles);
    const { n, boxes } = layout;
    for (let b = 0; b < n; b++) {
      const box = layout.units[2 * n + b];
      const seen = new Set([box[0]]);
      for (const c of seen) {
        for (const d of [c % n ? c - 1 : -1, c % n < n - 1 ? c + 1 : -1, c - n, c + n]) if (boxes[d] === b) seen.add(d);
      }
      assert.equal(seen.size, n);
    }
  }
});

test('hints alone solve a level, always with a reason', () => {
  for (const level of [1, 6, 33, 65, 135]) {
    const { layout, grid, solution } = L.createLevel(level);
    const now = grid.slice();
    while (now.includes(0)) {
      const step = L.hint(layout, now);
      assert.equal(step.value, solution[step.cell], `level ${level}`);
      assert.ok(step.why.length > 10);
      now[step.cell] = step.value;
    }
  }
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(42).grid, L.createLevel(42).grid);
});
