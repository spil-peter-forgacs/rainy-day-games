'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const score = (name, ...d) => L.BEDS.find((b) => b.name === name).score(d);

test('lines count what they say', () => {
  assert.equal(score('Fives', 5, 5, 2, 5, 1), 15);
  assert.equal(score('Three alike', 5, 5, 2, 5, 1), 18);
  assert.equal(score('Four alike', 5, 5, 2, 5, 1), 0);
  assert.equal(score('Three and two', 3, 3, 2, 2, 3), 25);
  assert.equal(score('Three and two', 3, 3, 2, 2, 1), 0);
  assert.equal(score('Four in a row', 3, 4, 5, 6, 3), 30);
  assert.equal(score('Five in a row', 1, 2, 3, 4, 5), 40);
  assert.equal(score('Five in a row', 1, 2, 3, 4, 6), 0);
  assert.equal(score('Five alike', 2, 2, 2, 2, 2), 50);
  assert.equal(score('Anything', 1, 2, 3, 4, 6), 16);
});

test('63 on the left bring 35 more', () => {
  const card = [3, 6, 9, 12, 15, 18].concat(new Array(7).fill(null));
  assert.equal(L.total(card), 98);
  card[0] = 2;
  assert.equal(L.total(card), 62);
});

test('kept dice stay, there are three throws, and a line is used once', () => {
  const random = luck(6);
  const s = L.newGame(2);
  L.roll(s, random);
  s.keep = [true, false, true, false, false];
  const [a, , c] = s.dice;
  L.roll(s, random);
  assert.deepEqual([s.dice[0], s.dice[2]], [a, c]);
  L.roll(s, random);
  assert.equal(L.roll(s, random), false);
  assert.ok(L.write(s, 12));
  assert.equal(s.turn, 1);
  L.roll(s, random); L.write(s, 0);
  L.roll(s, random);
  assert.equal(L.write(s, 12), false);
});

test('the owl keeps what is good and plays better than the snail', () => {
  const s = L.newGame(1);
  Object.assign(s, { dice: [6, 6, 6, 6, 2], thrown: 1 });
  assert.deepEqual(L.think(s, 2).keep, [true, true, true, true, false]);
  const random = luck(4);
  const mean = (skill, n) => { let sum = 0; for (let i = 0; i < n; i++) { const g = L.newGame(1); while (!L.done(g)) { if (!g.thrown) { L.roll(g, random); continue; } const act = L.think(g, skill, random); if (act.keep) { g.keep = act.keep; L.roll(g, random); } else L.write(g, act.bed); } sum += L.total(g.cards[0]); } return sum / n; };
  const [snail, mouse, owl] = [mean(0, 60), mean(1, 25), mean(2, 25)];
  assert.ok(owl > 190 && mouse > snail + 15 && owl > mouse, [snail, mouse, owl].join());
});
