'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** Plays; `react` is how long after coming up an animal is tapped. */
function play(mode, seconds, react, seed = 3, hogs = false) {
  const state = L.newGame(mode, seed);
  const events = [];
  for (let i = 0; i < seconds / L.STEP && !state.over; i++) {
    L.step(state, events);
    if (react !== null) state.holes.forEach((a, hole) => { if (a && !a.hit && a.t > react && (hogs || a.kind !== 'hedgehog')) L.tap(state, hole, events); });
  }
  return { state, events };
}

test('doing nothing loses all leaves', () => {
  const { state, events } = play(0, 60, null);
  assert.ok(state.over && state.score === 0);
  assert.equal(events.filter((e) => e.type === 'lost').length, L.LEAVES);
});

test('quick taps keep everything going and points grow in a row', () => {
  L.MODES.forEach((_, mode) => {
    const { state } = play(mode, 90, 0.3);
    assert.ok(!state.over, `mode ${mode}`);
    assert.ok(state.score > state.caught * 2);
  });
});

test('it gets faster: slow taps are too late in the end', () => {
  const { state } = play(2, 200, 0.62);
  assert.ok(state.over);
  assert.ok(state.time > 5);
});

test('hedgehogs cost a leaf, and leaving them alone costs nothing', () => {
  const { events } = play(1, 120, 0.25, 4, true);
  assert.ok(events.some((e) => e.type === 'lost' && e.why === 'spines'));
  const { events: calm } = play(1, 120, 0.25, 4);
  assert.ok(calm.some((e) => e.type === 'up' && e.kind === 'hedgehog'));
  assert.ok(!calm.some((e) => e.type === 'lost'));
});

test('an empty hole can be tapped without harm', () => {
  const state = L.newGame(0, 1);
  assert.ok(!L.tap(state, 0, []));
  assert.equal(state.leaves, L.LEAVES);
});
