'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('pipes turn clockwise', () => {
  assert.equal(L.turn(1), 2);
  assert.equal(L.turn(8), 1);
  assert.equal(L.turn(0b0101), 0b1010);
  assert.equal(L.turn(0b0011, 4), 0b0011);
});

test('water only passes between openings that face each other', () => {
  const garden = { cols: 3, rows: 1, source: 1 };
  assert.deepEqual(L.flow(garden, [2, 10, 8]).map((w) => w && w.distance), [1, 0, 1]);
  assert.deepEqual(L.flow(garden, [2, 10, 1]).map((w) => w && w.distance), [1, 0, null]);
  assert.equal(L.isSolved(garden, [2, 10, 8]), true);
  assert.equal(L.isSolved(garden, [2, 10, 1]), false);
});

test('counts taps to the target position', () => {
  assert.equal(L.tapsNeeded(1, 8), 3);
  assert.equal(L.tapsNeeded(5, 10), 1);
  assert.equal(L.tapsNeeded(5, 5), 0);
});

test('the solution counter agrees with trying everything on small gardens', () => {
  for (const level of [1, 2, 3, 6]) {
    const { pipes, ...garden } = L.createLevel(level);
    if (pipes.length > 9) {
      assert.equal(L.countSolutions(garden, pipes), 1);
      continue;
    }
    let count = 0;
    const choices = pipes.map((pipe) => [...new Set([0, 1, 2, 3].map((n) => L.turn(pipe, n)))]);
    const walk = (i, set) => {
      if (i === pipes.length) { if (L.isSolved(garden, set)) count++; return; }
      for (const pipe of choices[i]) walk(i + 1, set.concat(pipe));
    };
    walk(0, []);
    assert.equal(count, 1);
  }
  assert.equal(L.countSolutions({ cols: 2, rows: 1, source: 0 }, [1, 1]), 1);
  assert.equal(L.countSolutions({ cols: 2, rows: 2, source: 0 }, [1, 1, 3, 3]), 1);
  assert.equal(L.countSolutions({ cols: 2, rows: 2, source: 0 }, [1, 3, 3, 1]), 0, 'ends on opposite corners');
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(42), L.createLevel(42));
});

test('levels 1-300 start unsolved and are solved by exactly the stated number of taps', () => {
  for (let level = 1; level <= 300; level++) {
    const garden = L.createLevel(level);
    const { pipes, solution, fewest } = garden;
    assert.ok(!L.isSolved(garden, pipes));
    let taps = 0;
    const turned = pipes.map((pipe, i) => {
      const n = L.tapsNeeded(pipe, solution[i]);
      taps += n;
      return L.turn(pipe, n);
    });
    assert.ok(L.isSolved(garden, turned), `level ${level}`);
    assert.equal(taps, fewest);
  }
});
