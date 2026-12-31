'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('every map is 10 wide and fits above the paddle', () => {
  for (const map of L.MAPS) { assert.ok(map.length < 13); for (const row of map) assert.match(row, /^[.123x]{10}$/); }
});

test('a sun bounces, breaks clouds, and three lost ones end the game', () => {
  const level = { number: 1, speed: 8, clouds: [{ x: 5, y: 3, hits: 2, rock: false, gift: '' }] };
  const state = L.newGame(level);
  state.suns[0].held = 0;
  L.launch(state);
  state.suns[0].vx = 0;
  state.suns[0].vy = -1;
  const events = [];
  while (!state.over && state.t < 60) L.step(level, state, events);
  assert.ok(state.won);
  assert.deepEqual(events.filter((e) => e.type !== 'wall').map((e) => e.type), ['hit', 'paddle', 'break', 'over']);
  const other = L.newGame(level);
  const list = [];
  for (let i = 0; i < 3; i++) { L.launch(other); other.suns[0].x = 0.5; other.suns[0].y = 14.5; other.suns[0].vy = 1; other.suns[0].vx = 0; for (let k = 0; k < 400 && !list.slice(i).length; k++) L.step(level, other, list); }
  assert.deepEqual(list.map((e) => e.type), ['lost', 'lost', 'over']);
});

test('the robot clears every sky', () => {
  for (let n = 1; n <= L.MAPS.length * 2; n++) {
    const level = L.createLevel(n);
    const state = L.newGame(level);
    let steps = 0;
    while (!state.over && state.t < 400) { if (state.suns.every((s) => s.held !== null)) L.launch(state); if (steps++ % 4 === 0) state.aim = L.robot(state); L.step(level, state, []); }
    assert.ok(state.won, `sky ${n}: ${state.clouds.filter((c) => !c.rock).length} left after ${state.t.toFixed(0)} s, ${state.hearts} hearts`);
  }
});
