'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('levels 1-120: every town can be reached, and a calm player brings every train home', () => {
  for (let number = 1; number <= 120; number++) {
    const level = L.createLevel(number);
    const { towns, trains } = L.shapeOf(number);
    assert.equal(level.town.size, towns, `level ${number}`);
    assert.equal(new Set(level.town.values()).size, towns);
    assert.equal(level.splits.length, towns - 1);
    assert.deepEqual([...new Set(level.order)].sort(), [...level.town.values()].sort());
    level.track.forEach((piece, cell) => {
      if (piece) for (const dir of piece.to) assert.equal(level.track[L.beside(cell, dir)].from, (dir + 2) % 4, `level ${number}`);
    });
    const end = L.robot(level);
    assert.equal(end.home, trains, `level ${number}`);
    assert.equal(end.wrong, 0);
  }
});

test('trains follow the points, and three lost ones close the line', () => {
  const level = L.createLevel(4);
  const state = L.copy(level.fresh);
  const events = [];
  while (!state.over) L.step(level, state, events);
  const towns = new Set(events.filter((e) => e.type === 'home' || e.type === 'wrong').map((e) => e.cell));
  assert.equal(towns.size, 1, 'nobody turned the points');
  assert.equal(state.wrong, L.LIVES);
  assert.equal(events[events.length - 1].type, 'closed');
});

test('points stay put under a train', () => {
  const level = L.createLevel(2);
  const state = L.copy(level.fresh);
  const [cell] = level.splits;
  assert.ok(L.flip(state, cell));
  let held = 0;
  for (let i = 0; i < 60 * 12; i++) {
    L.step(level, state, []);
    if (L.isBusy(state, cell)) { held++; assert.ok(!L.flip(state, cell)); }
  }
  assert.ok(held > 20);
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(20).order, L.createLevel(20).order);
  assert.deepEqual(L.createLevel(20).track, L.createLevel(20).track);
});
