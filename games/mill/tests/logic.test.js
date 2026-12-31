'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const M = (from, to, take = L.NONE) => from * 625 + to * 25 + take;
const at = (light, dark, turn = 1, hand = [0, 0]) => { const p = L.start(); light.forEach((q) => { p.b[q] = 1; }); dark.forEach((q) => { p.b[q] = -1; }); return Object.assign(p, { turn, hand }); };

test('the board has sixteen mills and thirty-two lines', () => {
  assert.equal(L.MILLS.length, 16);
  assert.equal(L.NEXT.reduce((n, l) => n + l.length, 0), 64);
  for (const m of L.MILLS) { const [a, , c] = m.map(L.where); assert.ok(a[0] === c[0] || a[1] === c[1]); }
});

test('a mill takes a man, but none out of a mill while there are others', () => {
  const p = at([0, 1], [8, 9, 10, 20], 1, [1, 0]);
  const taking = L.moves(p).filter((m) => L.to(m) === 2);
  assert.deepEqual(taking, [M(L.NONE, 2, 20)]);
  const q = L.play(p, taking[0]);
  assert.equal(q.b[20], 0);
  const all = at([0, 1], [8, 9, 10], 1, [1, 0]);
  assert.equal(L.moves(all).filter((m) => L.to(m) === 2).length, 3);
});

test('men slide along lines, three may jump', () => {
  const p = at([0, 11, 20, 22], [4, 5, 7, 9]);
  assert.deepEqual(L.moves(p).filter((m) => L.from(m) === 0).map(L.to), [1]);
  assert.ok(L.moves(at([0, 11, 20], [4, 5, 7, 9])).filter((m) => L.from(m) === 0).length > 15);
});

test('two men left, or none that can move, is lost', () => {
  assert.equal(L.end(at([0, 1], [8, 9, 10])).winner, -1);
  assert.equal(L.end(at([0, 2, 4, 6], [1, 3, 5, 7])).winner, -1);
  assert.equal(L.end(L.start()), null);
});

test('the computer closes a mill, stops one, and the owl beats the snail', () => {
  assert.equal(L.to(L.think(at([0, 1, 12], [8, 10, 20], 1, [3, 3]), { depth: 1, ms: 900 }).move), 2);
  assert.equal(L.to(L.think(at([12, 5], [0, 1], 1, [3, 3]), { depth: 3, ms: 900 }).move), 2);
  let s = 3;
  const luck = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  let p = L.start();
  for (let i = 0; !L.end(p) && i < 300; i++) p = L.play(p, L.think(p, p.turn > 0 ? { depth: 3, ms: 400, luck } : { ...L.RIVALS[0], luck }).move);
  assert.equal(L.end(p).winner, 1);
});
