'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('balls that are neighbours touch, and it goes both ways', () => {
  const s = L.newGame(0, 1);
  s.layers.forEach((layer, k) => layer.cells.forEach((_, i) => {
    const a = L.at(s, k, i);
    for (const n of L.around(s, k, i)) {
      const b = L.at(s, ...n);
      assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 1) < 1e-9);
      assert.ok(L.around(s, ...n).some(([p, q]) => p === k && q === i));
    }
  }));
  assert.equal(Math.max(...s.layers[4].cells.map((_, i) => L.around(s, 4, i).length)), 12);
});

test('three of a colour burst', () => {
  const s = L.newGame(0, 1);
  for (const l of s.layers) l.cells.fill(L.NONE);
  const last = s.layers.length - 1;
  s.layers[last].cells.fill(2);
  s.layers[last].cells[12] = 1;
  s.layers[last].cells[13] = 1;
  s.now = 1;
  const p = L.at(s, last, 12).map((v, i) => v - L.SHOOTER[i]);
  const far = Math.hypot(...p);
  assert.ok(L.shoot(s, p.map((v) => v / far)));
  const events = [];
  for (let i = 0; i < 300 && s.ball; i++) L.tick(s, 1 / 120, events);
  assert.equal(events.find((e) => e.type === 'burst').popped.length, 3);
});

test('left alone the wall arrives', () => {
  for (let mode = 0; mode < 3; mode++) {
    const s = L.newGame(mode, 7);
    let t = 0;
    for (; !s.over && t < 900; t += 1 / 60) L.tick(s, 1 / 60, []);
    if (process.env.SHOW) console.log(L.MODES[mode].name, 'alone', Math.round(t), 's');
    assert.ok(s.over && t > 20);
  }
});

test('somebody who takes aim lasts for minutes', () => {
  for (let mode = 0; mode < 3; mode++) {
    const s = L.newGame(mode, 5);
    let [t, next] = [0, 0];
    for (; !s.over && t < 300; t += 1 / 30) {
      if (t >= next && !s.ball && s.wait <= 0) { const plan = L.robot(s); if (plan) { if (plan.swap) L.swap(s); L.shoot(s, plan.d); } next = t + 1.7; }
      L.tick(s, 1 / 30, []);
    }
    if (process.env.SHOW) console.log(L.MODES[mode].name, Math.round(t), 's', s.score, 'points', s.added, 'layers');
    assert.ok(t > 80, `${L.MODES[mode].name}: ${t}`);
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
      if (t >= next && !s.ball && s.wait <= 0) { const plan = L.robot(s); if (plan) { if (plan.swap) L.swap(s); L.shoot(s, plan.d); } next = t + 1.7; }
      L.tick(s, 1 / 30, events);
    }
    if (process.env.SHOW) console.log(level, s.won ? 'won' : 'lost', Math.round(t), 's', s.score, 'points');
    assert.ok(s.over, `level ${level} does not end`);
    if (s.won) { assert.ok(events.some((e) => e.type === 'won')); assert.equal(L.done(s), 1); } else lost++;
  }
  assert.ok(lost <= 2, `${lost} lost`);
});
