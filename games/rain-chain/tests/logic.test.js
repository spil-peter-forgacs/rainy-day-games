'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const { COLS, ROWS, N, CLOUD, STONE } = L;
/** A field without any chains, with these cells changed. */
function field(changes, need = [50, 50, 50, 50, 50]) {
  const cells = Array.from({ length: N }, (_, c) => ((c % COLS) + 2 * (Math.floor(c / COLS) % 2 ? 1 : 0)) % 4 + (Math.floor(c / COLS) % 4 > 1 ? 1 : 0));
  for (const [c, d] of Object.entries(changes)) cells[c] = d;
  return { level: 1, cells, fed: new Array(COLS).fill(ROWS), need, winds: 0 };
}

test('a chain needs three touching drops of one colour', () => {
  const s = field({ 0: 4, 8: 4, 16: 4, 2: 4, 40: STONE, 41: STONE, 42: STONE });
  assert.ok(L.canChain(s, [0, 8, 16]));
  assert.ok(L.canChain(s, [0, 8, 2]));
  assert.ok(!L.canChain(s, [0, 8]));
  assert.ok(!L.canChain(s, [0, 16, 8]));
  assert.ok(!L.canChain(s, [0, 8, 0]));
  assert.ok(!L.canChain(s, [40, 41, 42]));
});

test('drops fall, new ones rain in, jars fill', () => {
  const s = field({ 49: 4, 50: 4, 51: 4 }, [9, 0, 0, 0, 2]);
  const { state, gone, from } = L.collect(s, [49, 50, 51]);
  assert.equal(gone.length, 3);
  assert.deepEqual(state.need, [9, 0, 0, 0, 0]);
  assert.equal(state.cells[49], s.cells[42]);
  assert.equal(from[49], ROWS - 2);
  assert.equal(from[0], -1);
  assert.equal(from[6], 0);
  assert.deepEqual(state.fed.slice(0, 4), [9, 9, 9, 8]);
  assert.equal(s.cells[49], 4, 'the old state is untouched');
});

test('six drops leave a cloud, a cloud takes its neighbours, stones break', () => {
  const s = field({ 49: 4, 50: 4, 51: 4, 52: 4, 53: 4, 54: 4 });
  const first = L.collect(s, [49, 50, 51, 52, 53, 54]);
  assert.equal(first.state.cells[54], 4 + CLOUD);
  assert.equal(first.from[54], ROWS - 1);
  const c = field({ 49: 4, 50: 4, 51: 4 + CLOUD, 45: 0 });
  assert.equal(L.collect(c, [49, 50, 51]).gone.length, 3 + 4);
  const t = field({ 49: 4, 50: 4, 51: 4, 43: STONE, 45: STONE });
  assert.deepEqual(L.collect(t, [49, 50, 51]).gone.map((g) => g.cell).sort(), [43, 49, 50, 51]);
});

test('there is always a chain', () => {
  let { start: s } = L.createLevel(77);
  for (let i = 0; i < 60; i++) {
    assert.ok(L.hasChain(s));
    s = L.collect(s, L.chains(s)[0]).state;
    if (L.isDone(s)) s = { ...s, need: [99, 0, 0, 0, 0] };
  }
});

test('levels 1-250 can be done, and the way found works', () => {
  for (let level = 1; level <= 250; level++) {
    let { start: s } = L.createLevel(level);
    assert.ok(!L.isDone(s) && L.hasChain(s), `level ${level}`);
    const route = L.findRoute(s);
    assert.ok(route && route.length > 1, `level ${level}`);
    for (const chain of route) {
      assert.ok(L.canChain(s, chain), `level ${level}`);
      s = L.collect(s, chain).state;
    }
    assert.ok(L.isDone(s), `level ${level}`);
  }
});

test('the same chains give the same rain', () => {
  const play = () => { let { start: s } = L.createLevel(12); for (let i = 0; i < 5; i++) s = L.collect(s, L.chains(s)[0]).state; return s; };
  assert.deepEqual(play(), play());
});
