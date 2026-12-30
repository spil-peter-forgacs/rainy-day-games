'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** A field where nothing matches, with these cells on top: { cell: content }. */
function field(changes = {}, more = {}) {
  const cells = Array.from({ length: L.N }, (_, c) => ((c % L.COLS) % 3) + (Math.floor(c / L.COLS) % 2 ? 2 : 0));
  for (const [c, d] of Object.entries(changes)) cells[c] = d;
  return { level: 1, cells, fed: new Array(L.COLS).fill(L.ROWS), need: [0, 50, 0, 0, 0], help: [], winds: 0, ...more };
}
const at = (x, y) => y * L.COLS + x;
const row = (y, from, n) => Array.from({ length: n }, (_, i) => at(from + i, y));
const paint = (cells, d) => Object.fromEntries(cells.map((c) => [c, d]));
const gone = (result) => result.steps[0].gone.map((g) => g.cell);

test('levels are the same every time and new things come one by one', () => {
  for (let n = 1; n <= 300; n++) {
    const level = L.createLevel(n);
    assert.deepEqual(level.start, L.createLevel(n).start);
    assert.ok(L.hasChain(level.start) && !L.isDone(level.start), `level ${n}`);
  }
  for (const [kind, from] of Object.entries({ box: 3, ice: 6, nut: 9, moss: 21 })) {
    assert.ok(L.goals(L.createLevel(from).start)[kind] > 0, kind);
    for (let n = 1; n < from; n++) assert.equal(L.goals(L.createLevel(n).start)[kind], 0, `${kind} in ${n}`);
  }
  for (const [from, kind] of L.MEET) assert.ok(L.createLevel(from).start.help.some((h) => h.kind === kind));
});

test('chains need three touching loose drops of one colour', () => {
  const cells = row(4, 0, 4);
  const s = field(paint(cells, 3));
  assert.ok(L.canChain(s, cells) && L.canChain(s, cells.slice(0, 3)));
  assert.ok(!L.canChain(s, cells.slice(0, 2)));
  assert.ok(!L.canChain(s, [cells[0], cells[2], cells[1]]));
  assert.ok(!L.canChain(field({ ...paint(cells, 3), [cells[1]]: 28 }), cells.slice(0, 3)));
});

test('long chains leave a rocket, a bomb or a sun', () => {
  assert.equal(L.giftOf(row(4, 0, 5)), 0);
  assert.equal(L.giftOf(row(4, 0, 6)), L.ROW);
  assert.equal(L.giftOf([...row(4, 0, 5), at(4, 5)]), L.COLUMN);
  assert.equal(L.giftOf([...row(4, 0, 7), at(6, 5)]), L.BOMB);
  assert.equal(L.giftOf([...row(4, 0, 7), at(6, 5), at(5, 5), at(4, 5)]), L.SUN);
  const cells = row(7, 0, 6);
  const { state } = L.collect(field(paint(cells, 3)), cells);
  assert.equal(state.cells[at(5, 7)], 3 + 5 * L.ROW);
});

test('powers reach their cells and set each other off', () => {
  const cells = row(5, 0, 3);
  const rocket = L.collect(field({ ...paint(cells, 3), [cells[1]]: 3 + 5 * L.ROW }), cells);
  assert.equal(gone(rocket).length, 7);
  const both = L.collect(field({ ...paint(cells, 3), [cells[1]]: 3 + 5 * L.ROW, [at(6, 5)]: 5 * L.COLUMN }), cells);
  assert.equal(gone(both).length, 14);
  const bomb = L.collect(field({ ...paint(cells, 3), [cells[1]]: 3 + 5 * L.BOMB }), cells);
  assert.equal(gone(bomb).length, 12); // one of the thirteen lies outside
  const sun = L.collect(field({ ...paint(cells, 3), [cells[1]]: 3 + 5 * L.SUN, [at(6, 0)]: 3, [at(5, 1)]: 3 }), cells);
  assert.ok(gone(sun).includes(at(6, 0)) && gone(sun).includes(at(5, 1)));
});

test('boxes and ice take hits from chains beside them, once per chain', () => {
  const cells = row(6, 0, 3);
  const s = field({ ...paint(cells, 3), [at(0, 7)]: L.BOX + 1, [at(1, 7)]: L.BOX + 3, [at(2, 7)]: 1 + 50, [at(3, 7)]: L.BOX + 1 });
  const { state } = L.collect(s, cells);
  assert.ok(!L.boxOf(state.cells[at(0, 7)]));
  assert.equal(state.cells[at(1, 7)], L.BOX + 2);
  assert.equal(state.cells[at(2, 7)], 1 + 25);
  assert.equal(state.cells[at(3, 7)], L.BOX + 1); // only diagonal
});

test('nuts are collected at the bottom, moss grows when it is left alone', () => {
  const cells = row(7, 0, 3);
  const nut = L.collect(field({ ...paint(cells, 3), [at(1, 6)]: L.NUT }), cells);
  assert.equal(nut.steps.length, 2);
  assert.equal(L.goals(nut.state).nut, 0);
  const moss = L.collect(field({ ...paint(cells, 3), [at(6, 2)]: L.MOSS }), cells);
  assert.ok(moss.grown >= 0);
  assert.equal(L.goals(moss.state).moss, 2);
  const hurt = L.collect(field({ ...paint(cells, 3), [at(1, 6)]: L.MOSS }), cells);
  assert.equal(L.goals(hurt.state).moss, 0);
});

test('helpers charge with their colour and do their tricks', () => {
  const cells = row(7, 0, 3);
  const { state } = L.collect(field(paint(cells, 3), { help: [{ kind: 3, n: 10 }] }), cells);
  assert.ok(L.isReady(state.help[0]));
  const ready = (kind, changes) => L.help(field(changes, { help: [{ kind, n: L.FULL }] }), 0);
  const frog = ready(3);
  assert.equal(frog.state.cells.filter((d) => d === 3).length >= 9, true);
  assert.equal(ready(1).state.cells.filter((d) => L.powerOf(d)).length, 3);
  assert.equal(L.goals(ready(0, { 10: L.BOX + 1, 20: 25, 30: L.MOSS }).state).moss, 0);
  assert.ok(gone(ready(2)).length > 10);
  assert.equal(gone(ready(4)).length, 14);
  for (let kind = 0; kind < 5; kind++) assert.equal(ready(kind).state.help[0].n, 0);
});

test('drops never get lost, and the computer finishes every level', () => {
  for (let n = 1; n <= 200; n += n < 40 ? 1 : 7) {
    const { start } = L.createLevel(n);
    const route = L.findRoute(start);
    assert.ok(route, `level ${n}`);
    let state = start;
    for (const move of route) {
      if (!Array.isArray(move)) assert.ok(L.isReady(state.help[move.helper]));
      else assert.ok(L.canChain(state, move), `level ${n}`);
      state = (Array.isArray(move) ? L.collect(state, move) : L.help(state, move.helper)).state;
      state.cells.forEach((d, c) => assert.equal(d === L.NONE, start.cells[c] === L.NONE));
      assert.ok(L.isDone(state) || L.hasChain(state));
    }
    assert.ok(L.isDone(state));
  }
});
