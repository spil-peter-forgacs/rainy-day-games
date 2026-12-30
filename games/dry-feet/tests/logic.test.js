'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('neighbours: eight around a square, six around a hexagon, always mutual', () => {
  for (const hex of [false, true]) {
    const near = L.neighbours(5, 5, hex);
    assert.equal(near[12].length, hex ? 6 : 8);
    near.forEach((list, c) => list.forEach((d) => assert.ok(near[d].includes(c))));
  }
});

test('levels 1-300 can be crossed by reasoning alone, and reasoning never lies', () => {
  for (let level = 1; level <= 300; level++) {
    const m = L.createLevel(level);
    assert.equal(m.wet.filter(Boolean).length, m.puddles);
    assert.ok(m.start.some(Boolean) && m.start.every((o, c) => !o || !m.wet[c]), `level ${level}`);
    const opened = m.start.slice();
    const known = opened.map(() => 0);
    while (m.wet.some((w, c) => !w && !opened[c])) {
      const step = L.deduce(m, opened, known);
      assert.ok(step, `stuck in level ${level}`);
      assert.ok(step.dry.every((c) => !m.wet[c]) && step.wet.every((c) => m.wet[c]), `level ${level}: ${step.why}`);
      assert.ok(step.why.length > 10 && step.dry.length + step.wet.length > 0);
      for (const c of step.wet) known[c] = 1;
      for (const c of step.dry) L.open(m, opened, c);
    }
  }
});

test('the first levels need one number at a time, later ones compare numbers', () => {
  for (const level of [1, 2, 3, 4, 5]) {
    const m = L.createLevel(level);
    assert.ok(L.solve(m, m.start, 1));
  }
  const m = L.createLevel(50);
  assert.equal(L.solve(m, m.start, 1), null);
  assert.ok(L.solve(m, m.start, 3).hard >= 4);
});

test('opening a cell without puddles near opens its surroundings', () => {
  const near = L.neighbours(4, 1, false);
  const wet = [0, 0, 0, 1];
  const m = { near, wet, counts: near.map((list) => list.filter((c) => wet[c]).length) };
  const opened = [0, 0, 0, 0];
  assert.deepEqual(L.open(m, opened, 0), [0, 1, 2]);
  assert.deepEqual(L.open(m, opened, 3), []);
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(33).wet, L.createLevel(33).wet);
});
