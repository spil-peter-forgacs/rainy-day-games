'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const S = require('../../../shared/scenery.js');

test('every picture can be solved by looking at single lines', () => {
  for (let n = 1; n <= L.LAST * 2; n++) {
    const level = L.createLevel(n);
    const { cells } = L.solve(level);
    assert.ok(cells.every(Boolean) && L.isDone(level, cells), `level ${n}`);
    assert.ok(S.THINGS[level.thing], level.thing);
    assert.ok(level.w <= 15 && level.h <= 15);
  }
});

test('groups are counted right', () => {
  assert.deepEqual(L.cluesOf([1, 1, 0, 1, 0, 0, 1, 1, 1].map(Boolean)), [2, 1, 3]);
  assert.deepEqual(L.cluesOf([false, false]), []);
});

test('one line tells what is certain and nothing more', () => {
  const E = L.EMPTY;
  const F = L.FULL;
  const X = L.CROSS;
  assert.deepEqual(L.reason([E, E, E, E, E], [4]), [E, F, F, F, E]);
  assert.deepEqual(L.reason([E, E, E, E, E], [2, 2]), [F, F, X, F, F]);
  assert.deepEqual(L.reason([F, E, E, E, E], [2]), [F, F, X, X, X]);
  assert.deepEqual(L.reason([E, E, E], []), [X, X, X]);
  assert.equal(L.reason([F, X, F], [2]), null);
  // the same as trying everything
  let seed = 5;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let k = 0; k < 400; k++) {
    const n = 8;
    const real = Array.from({ length: n }, () => random() < 0.55);
    const now = real.map((full) => (random() < 0.3 ? (full ? F : X) : E));
    const clue = L.cluesOf(real);
    const ways = [];
    for (let b = 0; b < 2 ** n; b++) {
      const line = real.map((_, i) => !!(b >> i & 1));
      if (L.cluesOf(line).join() === clue.join() && line.every((full, i) => !now[i] || (now[i] === F) === full)) ways.push(line);
    }
    const wanted = now.map((d, i) => d || (ways.every((l) => l[i]) ? F : ways.every((l) => !l[i]) ? X : E));
    assert.deepEqual(L.reason(now, clue), wanted);
  }
});

test('hints always go on until the picture is ready, and mistakes are found', () => {
  for (const n of [1, 20, 90, 167]) {
    const level = L.createLevel(n);
    const cells = new Array(level.w * level.h).fill(L.EMPTY);
    for (let i = 0; i < 300 && !L.isDone(level, cells); i++) for (const [c, d] of L.hint(level, cells).cells) cells[c] = d;
    assert.ok(L.isDone(level, cells));
    const c = level.goal.indexOf(true);
    cells[c] = L.CROSS;
    assert.deepEqual(L.mistakes(level, cells), [c]);
  }
});
