'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const [UP, RIGHT, DOWN, LEFT] = [0, 1, 2, 3];
const KINDS = { '.': L.GRASS, '#': L.HEDGE, o: L.DRAIN, m: L.MUD, '~': L.POND };
/** Reads a garden drawn as text. */
const garden = (rows, grumpy = false) => ({ size: rows.length, cells: rows.join('').split('').map((c) => KINDS[c]), grumpy });

test('everyone steps together, hedges and edges hold some back', () => {
  const g = garden(['...', '.#.', '..~']);
  assert.deepEqual(L.step(g, [1, 0], DOWN), [1, 3]);
  assert.equal(L.step(g, [0, 1], UP), null);
});

test('a duckling that stands still blocks the ones behind it', () => {
  const g = garden(['...', '...', '..~']);
  assert.deepEqual(L.step(g, [0, 1], RIGHT), [1, 2]);
  assert.equal(L.step(g, [1, 2], RIGHT), null);
  assert.equal(L.step(g, [0, 1, 2], RIGHT), null);
});

test('mud holds for one step, drains swallow, the pond takes many', () => {
  const g = garden(['.m.', 'o~.', '...']);
  const inMud = L.step(g, [0], RIGHT);
  assert.deepEqual(inMud, [10]);
  assert.deepEqual(L.step(g, inMud, RIGHT), [1]);
  assert.ok(L.isLost(L.step(g, [0], DOWN)));
  assert.deepEqual(L.step(g, [5, 4 + 3], LEFT), [L.HOME, 6]);
  assert.ok(L.isHome([L.HOME, L.HOME]));
});

test('the grumpy one goes the other way, and nobody swaps places or shares a cell', () => {
  const g = garden(['....', '....', '....', '...~'], true);
  assert.deepEqual(L.step(g, [0, 7], RIGHT), [1, 6]);
  assert.deepEqual(L.step(g, [0, 1], RIGHT), null);
  assert.equal(L.step(g, [0, 2], RIGHT), null);
});

test('levels 1-300 work, and the solution leads everyone home', () => {
  for (let level = 1; level <= 300; level++) {
    const g = L.createLevel(level);
    assert.equal(new Set(g.ducks).size, g.ducks.length);
    assert.ok(g.ducks.every((d) => g.cells[d] === L.GRASS), `level ${level}`);
    let ducks = g.ducks;
    for (const dir of g.way) ducks = L.step(g, ducks, dir);
    assert.ok(L.isWon(g, ducks), `level ${level}`);
    if (g.need) { assert.ok(g.ducks.length >= 11 && g.need === Math.ceil(g.ducks.length * 0.8)); continue; }
    assert.ok(g.way.length >= Math.min(4, L.shapeOf(level).goal - 1), `level ${level}: ${g.way.length}`);
  }
});

test('nothing shorter exists (checked by a plain search)', () => {
  for (const level of [1, 2, 5, 9, 14, 16, 22]) {
    const g = L.createLevel(level);
    let layer = [g.ducks];
    const seen = new Set([String(g.ducks)]);
    let steps = 0;
    while (!layer.some(L.isHome)) {
      steps++;
      const next = [];
      for (const ducks of layer) {
        for (let dir = 0; dir < 4; dir++) {
          const to = L.step(g, ducks, dir);
          if (to && !L.isLost(to) && !seen.has(String(to))) { seen.add(String(to)); next.push(to); }
        }
      }
      layer = next;
    }
    assert.equal(steps, g.way.length, `level ${level}`);
  }
});

test('in a crowd most are enough, and too many lost ones end it', () => {
  const g = { need: 4 };
  assert.ok(L.isWon(g, [L.HOME, L.HOME, L.HOME, L.HOME, 7]));
  assert.ok(!L.isOver(g, [L.LOST, 1, 2, 3, 4]));
  assert.ok(L.isOver(g, [L.LOST, L.LOST, 2, 3, 4]));
  assert.ok(L.isOver({}, [L.LOST, 1]));
});
