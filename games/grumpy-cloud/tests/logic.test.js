'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const C = require('../../cloudburst/js/comb.js');

const until = (s, events, stop) => { for (let i = 0; i < 600 && !stop(); i++) L.tick(s, 1 / 60, events); };

test('a shot through a hole hits the cloud, one beside it brings a new row in time', () => {
  const s = L.newGame(3);
  for (const row of s.rows) row.cells.fill(C.NONE);
  s.rows[0].cells[0] = 1;
  while (Math.abs(L.cloudAt(s, 0.45).x - 4.5) > 0.2) L.tick(s, 1 / 60, []);
  const events = [];
  L.shoot(s, 0);
  until(s, events, () => !s.ball);
  assert.equal(events[0].type, 'hit');
  assert.equal(s.added, 1); // its revenge: a row without a gap
  assert.ok(s.rows[0].cells.every((v) => v !== C.NONE));
  const t = L.newGame(1);
  for (const row of t.rows) row.cells.fill(C.NONE);
  t.rows[0].cells[0] = 1;
  const { patience } = L.shapeOf(1);
  for (let i = 0; i < patience; i++) {
    while (Math.abs(L.cloudAt(t, 0.45).x - 4.5) < 2.4 || t.slip > 0) L.tick(t, 1 / 60, []);
    L.shoot(t, 0);
    until(t, events, () => !t.ball);
  }
  assert.equal(t.added, 1);
  assert.equal(t.misses, 0);
});

test('undo brings everything back', () => {
  const s = L.newGame(9);
  const old = L.keep(s);
  L.shoot(s, 0.2);
  until(s, [], () => !s.ball);
  assert.notDeepEqual(L.keep(s), old);
  L.back(s, old);
  assert.deepEqual(L.keep(s), old);
});

test('levels are the same for everybody and can be won', () => {
  assert.deepEqual(L.newGame(12), L.newGame(12));
  let lost = 0;
  for (let level = 1; level <= 60; level++) {
    const s = L.newGame(level);
    for (let wait = 0; !s.won && !s.over && s.shots < 150;) {
      const plan = L.robot(s, 61);
      const open = plan && !plan.sure && plan.value < 6 && wait < 200; // better wait for the cloud
      if (plan && !open && !s.ball && s.slip <= 0) { if (plan.swap) L.swap(s); L.shoot(s, plan.angle); wait = 0; } else wait++;
      for (let i = 0; i < 6 || s.ball; i++) L.tick(s, 1 / 60, []);
    }
    if (process.env.SHOW) console.log(level, s.won ? 'won' : 'lost', s.shots, 'shots', s.added, 'rows');
    if (!s.won) lost++;
  }
  assert.ok(lost <= 6, `${lost} lost`);
});
