'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const seconds = (table, state, time, work = () => {}) => {
  const events = [];
  for (let i = 0; i < time / L.STEP && !state.over; i++) { work(); L.step(table, state, events); }
  return events.map((e) => e.type);
};

test('a launched ball leaves the lane, however softly, and does not fall back into it', () => {
  L.TABLES.forEach((_, index) => {
    const table = L.makeTable(index);
    for (const power of [0.1, 0.5, 1]) {
      const state = L.newGame(table);
      seconds(table, state, 0.3);
      assert.ok(L.isWaiting(state));
      L.launch(state, power);
      seconds(table, state, 1.6);
      assert.ok(state.balls.every((b) => !b.lane && b.x < 8.9), `${table.name} at ${power}`);
    }
  });
});

test('nothing escapes from a table and every game ends', () => {
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  L.TABLES.forEach((_, index) => {
    const table = L.makeTable(index);
    for (let game = 0; game < 2; game++) {
      const state = L.newGame(table);
      const hold = [0, 0];
      seconds(table, state, 900, () => {
        if (L.isWaiting(state)) L.launch(state, random());
        for (const b of state.balls) {
          assert.ok(b.x > -0.1 && b.x < 10.1 && b.y > -0.1, `${table.name}: ${b.x}, ${b.y}`);
          const k = b.x < L.MID ? 0 : 1;
          if (b.y > 13.7 && b.y < 14.9 && Math.abs(b.x - L.MID) < 2 && hold[k] <= 0 && random() < 0.03) hold[k] = 0.18;
        }
        for (const k of [0, 1]) { L.setFlip(state, k, hold[k] > 0); hold[k] -= L.STEP; }
      });
      assert.ok(state.over, table.name);
      assert.ok(state.score > 0);
    }
  });
});

test('a flipper shoots a resting ball up the table', () => {
  const table = L.makeTable(0);
  const state = L.newGame(table);
  Object.assign(state.balls[0], { x: 3.6, y: 14.2, lane: false });
  L.setFlip(state, 0, true);
  let top = 99;
  seconds(table, state, 1, () => { if (state.balls[0]) top = Math.min(top, state.balls[0].y); });
  assert.ok(top < 9, `reached ${top}`);
});

test('a ball lost right after the launch comes back, later it does not', () => {
  const table = L.makeTable(0);
  const state = L.newGame(table);
  const drain = () => { Object.assign(state.balls[0], { x: 4.6, y: 16.9, vx: 0, vy: 5, lane: false }); return seconds(table, state, 0.5); };
  state.saved = 5;
  assert.ok(drain().includes('saved'));
  assert.equal(state.ball, 1);
  assert.ok(drain().includes('lost'));
  assert.equal(state.ball, 2);
});

test('the ball saver works once per ball, so a game always ends', () => {
  const table = L.makeTable(0);
  const state = L.newGame(table);
  const seen = [];
  for (let i = 0; i < 6 && !state.over; i++) {
    L.launch(state, 0.5);
    Object.assign(state.balls[0], { x: 4.6, y: 16.9, vx: 0, vy: 5, lane: false });
    seen.push(...seconds(table, state, 0.5));
  }
  assert.deepEqual(seen.filter((type) => type !== 'wall'), ['saved', 'lost', 'saved', 'lost', 'saved', 'lost', 'over']);
});

test('watering all flowers gives an extra ball first and multiball later', () => {
  const table = L.makeTable(1);
  const state = L.newGame(table);
  const hitAll = () => {
    const seen = [];
    for (const [x1, y1, x2, y2] of table.targets) {
      Object.assign(state.balls[0], { x: (x1 + x2) / 2, y: (y1 + y2) / 2 + 0.6, vx: 0, vy: -8, lane: false, held: 0 });
      seen.push(...seconds(table, state, 0.1));
    }
    return seen;
  };
  assert.ok(hitAll().includes('extra'));
  assert.equal(state.spare, 1);
  assert.ok(hitAll().includes('multi'));
  assert.equal(state.balls.length, 3);
});
