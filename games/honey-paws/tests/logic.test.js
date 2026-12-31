'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('every garden can be done by somebody who knows the rounds, without being seen', () => {
  for (let level = 1; level <= 60; level++) {
    const garden = L.createLevel(level);
    const plan = L.plan(garden, 300);
    assert.ok(plan, `level ${level}`);
    const s = L.newGame(garden);
    const dt = L.PACE / 15;
    for (const dir of plan) for (let i = 0; i < 15; i++) L.step(garden, s, dir, dt, []);
    for (let i = 0; i < 30 && !s.over; i++) L.step(garden, s, -1, dt, []);
    assert.ok(s.won, `level ${level}: ${s.got} of ${garden.things.length}`);
    assert.equal(s.lives, L.LIVES, `level ${level}`);
  }
});

test('hedges and high grass hide the cub, but not from very near', () => {
  const garden = { cells: new Array(L.COLS * L.ROWS).fill(L.LAWN) };
  const wasp = { x: 2, y: 5, face: 0, hidden: false };
  assert.ok(L.sees(garden, wasp, 5, 5));
  assert.ok(!L.sees(garden, wasp, 2, 2), 'behind its view');
  assert.ok(!L.sees(garden, wasp, 7, 5), 'too far');
  garden.cells[5 * L.COLS + 5] = L.GRASS;
  assert.ok(!L.sees(garden, wasp, 5, 5));
  garden.cells[5 * L.COLS + 3] = L.GRASS;
  assert.ok(L.sees(garden, wasp, 3, 5));
  garden.cells[5 * L.COLS + 4] = L.HEDGE;
  garden.cells[5 * L.COLS + 5] = L.LAWN;
  assert.ok(!L.sees(garden, wasp, 5, 5));
});

test('honey can be fetched in several goes, and a sting costs a heart but nothing else', () => {
  const cells = new Array(L.COLS * L.ROWS).fill(L.LAWN);
  const home = (L.ROWS - 1) * L.COLS + 4;
  const garden = { cells, home, things: [{ cell: home - L.COLS, kind: 'honey' }, { cell: 0, kind: 'flower' }], guards: [{ kind: 'wasp', shift: 0, time: 5, legs: [[5, 4, 2, 4, 2, Math.PI / 2]] }] };
  const s = L.newGame(garden);
  const run = (dir, seconds, events = []) => { for (let t = 0; t < seconds; t += 1 / 60) L.step(garden, s, dir, 1 / 60, events); return events; };
  run(0, 0.05);
  run(-1, 1.2);
  const first = s.things[0];
  assert.ok(first > 0.8 && first < L.HONEY);
  run(2, 0.05);
  run(-1, 0.6);
  assert.equal(s.things[0], first);
  run(0, 0.05);
  run(-1, 1.6);
  assert.equal(s.got, 1);
  const events = run(0, 6);
  assert.ok(events.some((e) => e.type === 'seen') && events.some((e) => e.type === 'sting'));
  assert.equal(s.got, 1);
  assert.ok(s.lives < L.LIVES);
});
