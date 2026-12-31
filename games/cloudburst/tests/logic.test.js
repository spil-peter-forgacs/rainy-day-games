'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const C = require('../js/comb.js');

const rowsOf = (...lines) => lines.map((line, i) => ({ odd: i % 2 === 1, cells: [...line].map((c) => (c === '.' ? C.NONE : c === '*' ? C.SUN : Number(c))) }));

test('neighbours touch, and every ball is a neighbour of its neighbours', () => {
  const rows = rowsOf('000000000', '00000000', '000000000');
  for (let r = 0; r < 3; r++) for (let c = 0; c < rows[r].cells.length; c++) for (const [p, q] of C.around(rows, r, c)) {
    assert.ok(Math.abs(Math.hypot(C.xOf(rows[r], c) - C.xOf(rows[p], q), (r - p) * C.HIGH) - 1) < 1e-9);
    assert.ok(C.around(rows, p, q).some(([a, b]) => a === r && b === c));
  }
});

test('three of a colour burst and what hung on them falls', () => {
  const rows = rowsOf('11.......', '2.......', '3........');
  rows[1].cells[0] = C.NONE;
  rows[1].cells[1] = 1; // under the second and third place of the first row
  rows[2].cells[1] = 3;
  const { popped, fallen } = C.land(rows, [0, 2], 1);
  assert.equal(popped.length, 4);
  assert.equal(fallen.length, 2);
  assert.equal(C.count(rows), 0);
});

test('a sun takes everything round it along', () => {
  const rows = rowsOf('012340123', '0.*.....', '.........');
  rows[1].cells[0] = C.NONE;
  const { popped } = C.land(rows, [1, 1], 5);
  assert.ok(popped.some(([, , v]) => v === C.SUN));
  assert.equal(rows[0].cells[2], C.NONE);
  assert.equal(rows[0].cells[0], 0);
});

test('a new row on top keeps the honeycomb whole', () => {
  const s = L.newGame(0, 4);
  for (let i = 0; i < 9; i++) { C.addRow(s, 4); assert.ok(s.rows.every((row, r) => !r || row.odd !== s.rows[r - 1].odd)); }
});

test('left alone the cloud comes down and it is over', () => {
  for (let mode = 0; mode < 3; mode++) {
    const s = L.newGame(mode, 7);
    let t = 0;
    while (!s.over && t < 900) { L.tick(s, 1 / 60, []); t += 1 / 60; }
    if (process.env.SHOW) console.log(L.MODES[mode].name, 'alone', Math.round(t), 's');
    assert.ok(s.over && t > 20);
  }
});

test('somebody who takes aim lasts for minutes', () => {
  for (let mode = 0; mode < 3; mode++) {
    const s = L.newGame(mode, 21);
    let t = 0;
    let next = 0;
    while (!s.over && t < 420) {
      if (t >= next && !s.balls.length) { const plan = L.robot(s); if (plan.swap) L.swap(s); L.shoot(s, plan.angle); next = t + 1.6; }
      L.tick(s, 1 / 30, []);
      t += 1 / 30;
    }
    if (process.env.SHOW) console.log(L.MODES[mode].name, Math.round(t), 's', s.score, 'points', s.added, 'rows');
    assert.ok(t > 90, `${L.MODES[mode].name}: ${t}`);
  }
});

test('levels have an end, are the same for everybody, and can be won', () => {
  assert.deepEqual(L.newGame(0, 5, 5), L.newGame(0, 5, 5));
  let lost = 0;
  for (let level = 1; level <= 50; level += level < 8 ? 1 : 3) {
    const s = L.newGame(0, level * 977, level);
    let [t, next] = [0, 0];
    const events = [];
    for (; !s.over && t < 600; t += 1 / 30) {
      if (t >= next && !s.balls.length) { const plan = L.robot(s); if (plan.swap) L.swap(s); L.shoot(s, plan.angle); next = t + 1.6; }
      L.tick(s, 1 / 30, events);
    }
    if (process.env.SHOW) console.log(level, s.won ? 'won' : 'lost', Math.round(t), 's', s.score, 'points');
    assert.ok(s.over, `level ${level} does not end`);
    if (s.won) { assert.ok(events.some((e) => e.type === 'won')); assert.equal(L.done(s), 1); } else lost++;
  }
  assert.ok(lost <= 2, `${lost} lost`);
});
