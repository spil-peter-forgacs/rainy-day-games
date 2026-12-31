'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** A position from rows of text: x black, o white. */
function from(rows, turn = 1) { const b = new Array(L.N).fill(0); rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'x') b[y * 9 + x] = 1; if (c === 'o') b[y * 9 + x] = -1; })); return { b, turn, ko: -1, passes: 0, taken: [0, 0] }; }
const luck = () => { let s = 11; return () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; };

test('stones without a free point are taken, and one may not fill the last one of one’s own', () => {
  const p = from(['.ox', 'ooxx', 'xxx'], 1);
  const q = L.play(p, 0);
  assert.deepEqual([q.b[1], q.b[9], q.b[10]], [0, 0, 0]);
  assert.equal(q.taken[0], 3);
  assert.ok(!L.moves(from(['.x', 'x'], -1)).includes(0));
});

test('a ko can’t be taken back at once', () => {
  const p = from(['.xo', 'x.xo', '.xo'].map((r) => r), -1);
  p.b[10] = -1; p.b[11] = 0; // white stands where black takes: .xo / xo.o / .xo
  const q = { ...p, turn: 1 };
  assert.ok(L.moves(q).includes(11));
  const r = L.play(q, 11);
  assert.equal(r.b[10], 0);
  assert.equal(r.ko, 10);
  assert.ok(!L.moves(r).includes(10));
});

test('two passes end the game, and land and lost stones are counted', () => {
  const rows = ['...x.o...', '...x.o...', '.o.xo....', '...xo....', '...xo....', '...xo....', '...xo....', '...xo....', '...xo....'];
  let p = from(rows);
  assert.equal(L.end([p]), null);
  p = L.play(L.play(p, L.PASS), L.PASS);
  const end = L.end([p]);
  assert.deepEqual(end.dead, [19]);
  assert.equal(end.black, 36);
  assert.equal(end.winner, -1);
  assert.deepEqual(L.end([p]), end);
});

test('somebody who thinks beats a snail', () => {
  const states = [L.start()];
  const r = luck();
  while (states.length < 200 && !L.end(states)) { const q = states[states.length - 1]; states.push(L.play(q, L.think(q, { ...(q.turn < 0 ? { games: 400 } : L.RIVALS[0]), ms: 9000, luck: r }).move)); }
  assert.equal(L.end(states).winner, -1);
});
