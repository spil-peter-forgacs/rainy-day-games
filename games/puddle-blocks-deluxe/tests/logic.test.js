'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** A field where no two neighbours match, with these cells on top: { cell: content }. */
function field(changes = {}, more = {}) {
  const cells = Array.from({ length: L.N }, (_, c) => ((c % L.COLS) + Math.floor(c / L.COLS)) % 3);
  for (const [c, d] of Object.entries(changes)) cells[c] = d;
  return { level: 1, cells, floor: new Array(L.N).fill(0), fed: new Array(L.COLS).fill(L.ROWS), need: [0, 50, 0, 0, 0], winds: 0, ...more };
}
const at = (x, y) => y * L.COLS + x;
const row = (y, from, n) => Array.from({ length: n }, (_, i) => at(from + i, y));
const paint = (cells, d) => Object.fromEntries(cells.map((c) => [c, d]));
const gone = (result) => new Set(result.steps[0].gone.map((g) => g.cell));

test('levels are the same every time and new things come one by one', () => {
  for (let n = 1; n <= 300; n++) {
    const { start } = L.createLevel(n);
    assert.deepEqual(start, L.createLevel(n).start);
    assert.ok(L.hasMove(start) && !L.isDone(start), `level ${n}`);
  }
  for (const [kind, from] of Object.entries({ box: 3, puddle: 6, duck: 9, bubble: 13 })) {
    assert.ok(L.goals(L.createLevel(from).start)[kind] > 0, kind);
    for (let n = 1; n < from; n++) assert.equal(L.goals(L.createLevel(n).start)[kind], 0, `${kind} in ${n}`);
  }
});

test('two or more touching blocks go, single ones stay', () => {
  const s = field({ ...paint(row(8, 0, 2), 3), ...paint(row(2, 5, 2), 4) }); // the second pair keeps the wind away
  assert.equal(L.tap(s, at(5, 5)), null);
  const result = L.tap(s, at(0, 8));
  assert.equal(gone(result).size, 2);
  assert.equal(result.state.cells[at(0, 8)], s.cells[at(0, 7)]);
  assert.equal(L.tap(field({ [at(0, 8)]: L.BOX + 1 }), at(0, 8)), null);
});

test('big groups leave a present where the finger was', () => {
  const left = (n) => L.tap(field(paint(row(8, 0, Math.min(n, 8)).concat(row(7, 0, n - 8)), 3)), at(0, 8)).state.cells[at(0, 8)];
  assert.ok(left(4) < 5);
  assert.equal(left(5), L.COLUMN);
  assert.equal(left(7), L.BOMB);
  assert.equal(left(9), L.SUN + 3);
  const tall = [4, 5, 6, 7, 8].map((y) => at(2, y));
  assert.equal(L.tap(field(paint(tall, 3)), at(2, 8)).state.cells[at(2, 8)], L.ROW);
});

test('presents alone and in pairs', () => {
  const c = at(4, 4);
  const fire = (a, b) => gone(L.tap(field(b ? { [c]: a, [at(5, 4)]: b } : { [c]: a }), c)).size;
  assert.equal(fire(L.ROW), L.COLS);
  assert.equal(fire(L.COLUMN), L.ROWS);
  assert.equal(fire(L.BOMB), 9);
  assert.equal(fire(L.ROW, L.ROW), L.COLS + L.ROWS - 1);
  assert.equal(fire(L.BOMB, L.BOMB), 25);
  assert.equal(fire(L.BOMB, L.ROW), 3 * L.COLS + 3 * L.ROWS - 9);
  assert.equal(fire(L.SUN, L.SUN + 1), L.N);
  assert.ok(fire(L.SUN + 1, L.ROW) > 40);
  // one sets off the other
  assert.equal(gone(L.tap(field({ [c]: L.ROW, [at(0, 4)]: L.COLUMN }), c)).size, L.COLS + L.ROWS - 1);
});

test('blocks a sun turned into rockets still count', () => {
  const c = at(4, 4);
  const result = L.tap(field({ [c]: L.SUN + 1, [at(5, 4)]: L.ROW }, { need: [0, 24, 0, 0, 0] }), c);
  assert.equal(result.state.need[1], 0);
});

test('boxes, bubbles, puddles and ducks', () => {
  const cells = row(8, 0, 3);
  const s = field({ ...paint(cells, 3), [at(0, 7)]: L.BOX + 2, [at(1, 7)]: 25, [at(2, 7)]: L.DUCK, [at(3, 7)]: L.BOX + 1 });
  s.floor[at(0, 8)] = 2;
  s.floor[at(1, 8)] = 1;
  s.floor[at(5, 5)] = 1;
  const { state, steps } = L.tap(s, cells[0]);
  assert.equal(state.cells[at(0, 8)], L.BOX + 1);
  assert.equal(state.cells[at(1, 8)], 0);
  assert.equal(steps.length, 2); // the duck went from the bottom
  assert.equal(L.goals(state).duck, 0);
  assert.equal(L.goals(state).box, 2); // the last one only touched a corner
  assert.deepEqual([state.floor[at(0, 8)], state.floor[at(1, 8)], state.floor[at(5, 5)]], [1, 0, 1]);
});

test('nothing gets lost, and the computer finishes every level', () => {
  for (let n = 1; n <= 200; n += n < 30 ? 1 : 9) {
    const { start } = L.createLevel(n);
    const route = L.findRoute(start);
    assert.ok(route && route.length < 80, `level ${n}`);
    let state = start;
    for (const cell of route) {
      state = L.tap(state, cell).state;
      state.cells.forEach((d, c) => assert.equal(d === L.NONE, start.cells[c] === L.NONE));
      assert.ok(L.isDone(state) || L.hasMove(state));
    }
    assert.ok(L.isDone(state));
  }
});
