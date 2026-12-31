'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** Plays for some seconds; `react` is how early a hedge is raised, or null to do nothing. */
function play(mode, seconds, react, seed = 5) {
  const state = L.newGame(mode, seed);
  const events = [];
  for (let i = 0; i < seconds / L.STEP && !state.over; i++) {
    if (react !== null) for (const ball of state.balls) { const { time, side } = L.ahead(state, ball); if (time < react) L.raise(state, side); }
    L.step(state, events);
  }
  return { state, events };
}

test('without hedges three balls are lost and the game is over', () => {
  const { state, events } = play(0, 60, null);
  assert.ok(state.over);
  assert.equal(events.filter((e) => e.type === 'lost').length, 3);
  assert.equal(state.score, 0);
});

test('hedges in time keep the ball in, for a long time and in every mode', () => {
  L.MODES.forEach((_, mode) => {
    const { state } = play(mode, 120, 0.15);
    assert.ok(state.score > 60, `mode ${mode}: ${state.score}`);
    if (mode < 2) assert.equal(state.lives, 3);
  });
});

test('a hedge that comes too early is gone again', () => {
  const state = L.newGame(0, 1);
  assert.ok(L.raise(state, 0));
  assert.ok(!L.raise(state, 0));
  assert.ok(L.isUp(state, 0));
  for (let i = 0; i < (L.UP + 0.02) / L.STEP; i++) L.step(state, []);
  assert.ok(!L.isUp(state, 0));
  assert.ok(!L.raise(state, 0)); // resting
  for (let i = 0; i < L.REST / L.STEP; i++) L.step(state, []);
  assert.ok(L.raise(state, 0));
});

test('the ball gets faster and visits all sides', () => {
  const { state, events } = play(1, 90, 0.12);
  assert.ok(L.speedOf(state) > L.MODES[1].speed * 1.5);
  const sides = new Set(events.filter((e) => e.type === 'bounce').map((e) => e.side));
  assert.equal(sides.size, 4);
});
