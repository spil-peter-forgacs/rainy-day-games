'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const bare = (more) => ({ number: 1, length: 5, right: [0, 1], wanted: [1, 0], drops: [], clouds: [], gusts: [], ...more });
const run = (level, state = L.newGame()) => { const events = []; while (!state.over) L.step(level, state, events); return { state, types: events.map((e) => e.type) }; };

test('right drops count, wrong ones wash one away, out of reach is missed', () => {
  const drop = (at, x, c) => ({ at, x, c, v: 4 });
  assert.deepEqual(run(bare({ drops: [drop(1, 5, 0), drop(2, 9, 0)] })).types, ['right', 'full', 'miss', 'over']);
  const { state, types } = run(bare({ drops: [drop(1, 5, 0), drop(2, 5, 4)] }));
  assert.deepEqual(types, ['right', 'full', 'wrong', 'over']);
  assert.equal(state.got[0], 0);
  assert.equal(L.missing(bare(), state), 1);
});

test('three thunderclouds end the flight, wind pushes', () => {
  const cloud = (at) => ({ at, x: 5, half: 1, v: 3 });
  const { state } = run(bare({ length: 12, clouds: [cloud(1), cloud(4), cloud(7)] }));
  assert.equal(state.hearts, 0);
  assert.ok(state.t < 8);
  assert.ok(run(bare({ gusts: [{ from: 1, to: 3, push: 2 }] })).state.x > 6);
});

test('the robot brings home every flight, without a scratch', () => {
  for (let n = 1; n <= 150; n++) {
    const level = L.createFlight(n);
    const { state, events } = L.fly(level);
    assert.ok(events.at(-1).won, `flight ${n}: ${L.missing(level, state)} missing, ${state.hearts} hearts`);
    assert.equal(state.hearts, L.HEARTS, `flight ${n}`);
    assert.deepEqual(level, L.createFlight(n));
  }
});
