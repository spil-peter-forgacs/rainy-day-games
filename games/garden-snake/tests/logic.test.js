'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('it moves, comes back on the other side, and does not turn back', () => {
  const s = L.newGame(0, 3);
  assert.equal(L.turn(s, 2), false);
  for (let i = 0; i < 12; i++) L.step(s, []);
  assert.equal(s.body[0], L.at((3 + 12) % L.W, 14));
  assert.ok(L.turn(s, 3) && L.turn(s, 2) && !L.turn(s, 1));
  L.step(s, []);
  assert.equal(s.body[0], L.at(0, 13));
});

test('one step to think before a crash, three hearts', () => {
  const s = L.newGame(4, 3);
  s.food = L.at(1, 1);
  const types = [];
  while (!s.over) { const e = []; L.step(s, e); types.push(...e.map((x) => x.type)); }
  assert.deepEqual(types, ['close', 'crash', 'close', 'crash', 'close', 'crash', 'over']);
  const t = L.newGame(4, 3);
  while (!t.stuck) L.step(t, []);
  L.turn(t, 3);
  L.step(t, []);
  assert.equal(t.hearts, L.HEARTS);
});

test('every free place of every garden can be reached', () => {
  L.GARDENS.forEach((g, mode) => {
    const seen = new Set([L.newGame(mode).body[0]]);
    for (const p of seen) for (let d = 0; d < 4; d++) { const q = L.ahead(mode, p, d); if (!L.isHedge(mode, q)) seen.add(q); }
    const holes = (g.holes || []).flat();
    for (const p of holes) assert.ok(!L.isHedge(mode, p), g.name);
    for (let p = 0; p < L.W * L.H; p++) assert.ok(L.isHedge(mode, p) || holes.includes(p) || seen.has(p), `${g.name}: ${p % L.W}, ${Math.floor(p / L.W)}`);
    for (const p of L.newGame(mode).body) assert.ok(!L.isHedge(mode, p), g.name);
  });
});

test('the robot finishes every garden', () => {
  L.GARDENS.forEach((g, mode) => {
    for (let seed = 1; seed <= 4; seed++) {
      const s = L.newGame(mode, seed * 97);
      for (let i = 0; i < 6000 && !s.over && s.eaten < 25; i++) { L.turn(s, L.robot(s)); L.step(s, []); }
      assert.ok(s.eaten >= (g.goal || 25), `${g.name}, seed ${seed}: ${s.eaten}`);
      if (g.goal) assert.ok(s.won, g.name);
    }
  });
});
