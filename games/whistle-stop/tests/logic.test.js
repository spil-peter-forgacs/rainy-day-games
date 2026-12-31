'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('all 60 levels can be done without a crash', () => {
  for (let level = 1; level <= 60; level++) {
    const land = L.createLevel(level);
    const end = L.robot(land);
    assert.ok(end.won, `level ${level}`);
    assert.equal(end.crashes, 0, `level ${level}`);
    assert.equal(end.home, land.items.length);
  }
  assert.deepEqual(L.createLevel(61).items, L.createLevel(21).items);
});

test('loops only cross at right angles, and platforms lie beside their loops', () => {
  for (let level = 1; level <= 60; level++) {
    const land = L.createLevel(level);
    for (const cell of land.crossings) {
      const [p, q] = land.loops.flatMap((loop) => loop.filter((e) => e.cell === cell));
      assert.ok((p.a + p.b) % 2 === 0 && (q.a + q.b) % 2 === 0 && p.a % 2 !== q.a % 2);
    }
    for (const e of land.stations) for (const { loop, stop } of e.by) {
      const { cell } = land.loops[loop][stop];
      assert.equal(Math.abs((cell % L.COLS) - (e.cell % L.COLS)) + Math.abs(Math.floor(cell / L.COLS) - Math.floor(e.cell / L.COLS)), 1);
    }
  }
});

test('two trains on one crossing crash once, and go on afterwards', () => {
  const land = L.createLevel(2);
  const state = L.newGame(land);
  const [cell] = land.crossings;
  state.trains.forEach((t) => { t.d = land.loops[t.loop].findIndex((p) => p.cell === cell) + 0.8; });
  const events = [];
  L.step(land, state, 1 / 60, events);
  assert.equal(events.filter((e) => e.type === 'crash').length, 1);
  for (let i = 0; i < 300; i++) L.step(land, state, 1 / 60, events);
  assert.equal(state.crashes, 1);
  assert.ok(state.trains.every((t) => t.go));
});

test('wagons come and go at the shed, but not when somebody is in them', () => {
  const land = Array.from({ length: 30 }, (_, i) => L.createLevel(i + 8)).find((l) => l.shed);
  const state = L.newGame(land);
  assert.equal(L.couple(land, state, 0), false);
  const { loop, stop } = land.shed.by[0];
  const i = state.trains.findIndex((t) => t.loop === loop);
  const train = state.trains[i];
  train.d = stop + 0.95;
  assert.equal(L.atShed(land, state), i);
  const before = train.cars.length;
  assert.ok(L.couple(land, state, 0));
  assert.equal(train.cars.length, before + 1);
  train.cars[before].load.push(0);
  assert.equal(L.uncouple(land, state), false);
  train.cars[before].load.pop();
  assert.ok(L.uncouple(land, state));
  assert.equal(state.stock.length, land.stock.length);
});
