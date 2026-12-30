'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const size = { cols: 3, rows: 3 };
const X = L.CLEAR;

test('panes match by colour or picture, mosaics with the side that touches', () => {
  assert.ok(L.goes({ c: 0, s: 1 }, { c: 0, s: 2 }, 1));
  assert.ok(L.goes({ c: 0, s: 1 }, { c: 3, s: 1 }, 1));
  assert.ok(!L.goes({ c: 0, s: 1 }, { c: 3, s: 2 }, 1));
  const mosaic = { sides: [0, 1, X, 2] };
  assert.ok(L.goes(mosaic, { c: 1, s: 5 }, 1));
  assert.ok(!L.goes(mosaic, { c: 0, s: 5 }, 1));
  assert.ok(L.goes(mosaic, { c: 4, s: 5 }, 2), 'clear goes with everything');
  assert.ok(L.goes({ c: 2, s: 0 }, mosaic, 1), 'seen from the other side');
});

test('a pane must touch another one and go with all neighbours', () => {
  const cells = [{ c: 0, s: 0 }, null, { c: 1, s: 1 }, null, null, null, null, null, { wall: true }];
  assert.ok(!L.fits(size, cells, 6, { c: 0, s: 0 }), 'touches nothing');
  assert.ok(!L.fits(size, cells, 5, { c: 0, s: 0 }));
  assert.ok(L.fits(size, cells, 1, { c: 0, s: 1 }));
  assert.ok(!L.fits(size, cells, 1, { c: 0, s: 0 }));
  assert.ok(!L.fits(size, cells, 8, { c: 0, s: 0 }));
});

test('full rows and columns disappear, not with a stone in them', () => {
  const a = { c: 0, s: 0 };
  let result = L.put(size, [a, a, null, null, null, a, null, null, a], 2, a);
  assert.equal(result.lines, 2);
  assert.deepEqual(result.cells, new Array(9).fill(null));
  result = L.put(size, [a, a, null, null, null, a, null, null, { wall: true }], 2, a);
  assert.equal(result.lines, 1);
  assert.deepEqual(result.cells, [null, null, null, null, null, a, null, null, { wall: true }]);
});

test('levels 1-150 can be done with the panes promised, and hints find a way back', () => {
  for (let n = 1; n <= 150; n++) {
    const level = L.createLevel(n);
    let state = L.newGame(level);
    assert.ok(!L.isDone(state.cells));
    level.start.forEach((pane, at) => { // the start obeys the rules as well
      if (pane && !pane.wall) for (const side of [1, 2]) { const b = L.beside(level, at, side); if (b >= 0 && level.start[b] && !level.start[b].wall) assert.ok(L.goes(pane, level.start[b], side), `level ${n}`); }
    });
    while (!L.isDone(state.cells)) {
      const { k, at, sure } = L.advise(level, state);
      assert.ok(sure, `level ${n}`);
      ({ state } = L.play(level, state, k, at));
    }
    assert.equal(state.used, level.queue.length);
    state = L.drop(L.newGame(level), 0); // a false start
    for (let i = 0; i < 400 && !L.isDone(state.cells); i++) { const { k, at } = L.advise(level, state); state = at < 0 ? L.drop(state, k) : L.play(level, state, k, at).state; }
    assert.ok(L.isDone(state.cells), `level ${n} from a false start`);
  }
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(40), L.createLevel(40));
});
