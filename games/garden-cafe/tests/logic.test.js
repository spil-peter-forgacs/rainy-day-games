'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const run = (level, state, seconds) => { const events = []; for (let i = 0; i < seconds / L.STEP; i++) L.step(level, state, events); return events; };

test('days are the same every time and can be done', () => {
  for (let day = 1; day <= 120; day++) {
    const level = L.createDay(day);
    assert.deepEqual(level, L.createDay(day));
    for (const g of level.guests) for (const f of g.wants) assert.ok(level.shape.shelf.includes(f) || level.shape.cooked.includes(f));
    const end = L.robot(level);
    assert.ok(end.over && end.coins >= L.goalOf(level) && end.lost <= 5, `day ${day}: ${end.coins}, ${end.lost} lost`);
    if (day <= 20) assert.ok(L.robot(level, 0.95).coins >= L.goalOf(level), `day ${day} is too hard`);
  }
});

test('a guest pays for what was asked for, and more when it was quick', () => {
  const level = L.createDay(1);
  const state = L.newGame(level);
  run(level, state, 1.5);
  const seat = state.seats.findIndex(Boolean);
  const [food] = state.seats[seat].wants;
  const other = level.shape.shelf.find((f) => f !== food);
  L.take(state, other);
  assert.deepEqual(L.serve(level, state, seat, []), []);
  L.take(state, food);
  const events = [];
  assert.deepEqual(L.serve(level, state, seat, events), [food]);
  assert.equal(events[0].type, 'happy');
  assert.equal(state.coins, L.priceOf(food) + 6);
  assert.deepEqual(state.tray, [other]);
});

test('the tray holds three things', () => {
  const state = L.newGame(L.createDay(1));
  for (let i = 0; i < 3; i++) assert.ok(L.take(state, 'apple'));
  assert.ok(!L.take(state, 'apple'));
  assert.ok(L.drop(state, 1) && state.tray.length === 2);
  assert.ok(!L.drop(state, 2));
});

test('tea takes a while, and burns when it is forgotten', () => {
  const level = L.createDay(9);
  const state = L.newGame(level);
  assert.equal(L.use(level, state, 0), 'start');
  run(level, state, 1);
  assert.ok(!L.isReady(state.machines[0], state.machines[0].spots[0]));
  run(level, state, 2);
  assert.equal(L.use(level, state, 0), 'take');
  assert.deepEqual(state.tray, ['cup']);
  L.use(level, state, 0);
  assert.ok(run(level, state, L.COOKED.cup.time + L.BURN + 0.2).some((e) => e.type === 'burnt'));
  assert.equal(L.use(level, state, 0), 'clean');
  assert.equal(state.tray.length, 1);
});

test('guests who wait too long go away, and the day ends', () => {
  const level = L.createDay(4);
  const state = L.newGame(level);
  const events = run(level, state, 400);
  assert.ok(state.over && state.coins === 0);
  assert.equal(events.filter((e) => e.type === 'angry').length, level.guests.length);
});
