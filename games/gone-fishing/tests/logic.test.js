'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const pond = (more) => ({ number: 1, weather: 'day', w: 10, d: 12, wanted: [{ id: 'perch', n: 1 }], swimmers: [], jellies: [], time: 20, ...more });
const swimmer = (more) => ({ id: 'perch', x: 5, y: 4, home: 4, dir: 1, v: 0, wave: 0, cm: 20, gone: 0, ...more });
function go(level, x, y, seconds, state = L.newGame(level), events = []) {
  for (let i = 0; i < seconds / L.STEP && !state.over; i++) { state.aimX = x; state.aimY = y; L.step(level, state, events); }
  return { state, events, types: events.map((e) => e.type) };
}

test('a fish bites, comes up and counts', () => {
  const level = pond({ swimmers: [swimmer()] });
  const down = go(level, 5.2, 4, 1.5);
  assert.deepEqual(down.types, ['bite']);
  const up = go(level, 5, 0, 2, down.state, down.events);
  assert.deepEqual(up.types, ['bite', 'landed', 'over']);
  assert.ok(up.state.won && up.state.score > 10);
});

test('a jellyfish frees the fish, the day ends', () => {
  const level = pond({ swimmers: [swimmer()], jellies: [{ x: 5, home: 2.6, range: 0, wave: 0, v: 1 }] });
  const { state, types } = go(level, 8, 4, 1);
  go(level, 5.2, 4, 1.5, state, []);
  const up = go(level, 5, 0, 1.6, state);
  assert.deepEqual([types, up.types], [[], ['lost', 'zap']]);
  assert.equal(go(level, 9, 9, 30, state).state.won, false);
});

test('the robot brings everything home, upright and lying', () => {
  const seen = new Set();
  for (let n = 1; n <= 80; n++) for (const wide of [false, true]) {
    const level = L.createLevel(n, wide);
    const state = L.trip(level);
    assert.ok(state.won, `level ${n} ${wide}: ${JSON.stringify(L.missing(level, state))}`);
    assert.ok(level.robot < 150, `level ${n} ${wide}: ${level.robot}`);
    assert.deepEqual(level.wanted, L.createLevel(n, !wide).wanted);
    level.swimmers.forEach((s) => seen.add(s.id));
  }
  for (const { id } of L.FISH) assert.ok(seen.has(id), id);
});
