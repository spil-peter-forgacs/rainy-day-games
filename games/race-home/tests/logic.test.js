'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const at = (positions, turn, die) => { const s = L.newGame([0, 1, 2, 3]); positions.forEach((p, c) => { if (p) s.at[c] = p; }); return Object.assign(s, { turn, die, tries: 1 }); };

test('the path goes round the garden, and every colour has its own quarter', () => {
  assert.equal(L.PATH.length, 40);
  L.PATH.forEach(([x, y], i) => { const [a, b] = L.PATH[(i + 1) % 40]; assert.equal(Math.abs(a - x) + Math.abs(b - y), 1); });
  const all = new Set([0, 1, 2, 3].flatMap((c) => [40, 41, 42, 43].map((s) => L.where(c, 0, s).join())).concat(L.PATH.map((p) => p.join())));
  assert.equal(all.size, 56);
  for (let c = 0; c < 4; c++) { const [x, y] = L.where(c, 0, 39); const [a, b] = L.where(c, 0, 40); assert.equal(Math.abs(a - x) + Math.abs(b - y), 1); }
});

test('a six lets one out and throws again, others wait for it', () => {
  const s = at([[-1, -1, -1, -1]], 0, 5);
  assert.deepEqual(L.moves(s), []);
  s.die = 6;
  assert.deepEqual(L.moves(s), [0]);
  const r = L.go(s, 0);
  assert.deepEqual([r.to, r.again, s.turn], [0, true, 0]);
  s.die = 3;
  assert.deepEqual(L.moves(s), [0], 'the first square has to be cleared');
});

test('who is hit goes back to the nest', () => {
  const s = at([[4, -1, -1, -1], null, null, [16, -1, -1, -1]], 0, 2); // colour 3 stands on the same cell as step 6 of colour 0
  const r = L.go(s, 0);
  assert.deepEqual(r.beaten, [3, 0]);
  assert.equal(s.at[3][0], -1);
  assert.equal(s.turn, 1);
});

test('home must be reached exactly and without jumping over others', () => {
  assert.deepEqual(L.moves(at([[39, 41, -1, -1]], 0, 5)), []);
  assert.deepEqual(L.moves(at([[39, 41, -1, -1]], 0, 1)), [0, 1]);
  assert.deepEqual(L.moves(at([[39, 41, -1, -1]], 0, 3)), []);
});

test('every race comes to an end, and all four are home', () => {
  const random = luck(7);
  for (let n = 0; n < 40; n++) {
    const s = L.newGame(n % 2 ? [0, 2] : [0, 1, 2, 3]);
    let k = 0;
    while (s.winner < 0 && k++ < 6000) { L.roll(s, random); const can = L.moves(s); if (!can.length) L.pass(s); else { const i = L.think(s, random); assert.ok(can.includes(i)); L.go(s, i); } }
    assert.ok(s.winner >= 0);
    assert.deepEqual(s.at[s.winner].slice().sort(), [40, 41, 42, 43]);
  }
});
