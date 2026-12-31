'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

test('boats never touch each other and stay in the pond', () => {
  const random = luck(5);
  for (let n = 0; n < 100; n++) {
    const boats = L.scatter(random);
    assert.deepEqual(boats.map((b) => b.long), L.FLEET);
    boats.forEach((b, i) => { assert.ok(L.fits(b.at, b.long, b.down)); assert.ok(L.free(boats.filter((_, k) => k !== i), b.cells)); });
  }
});

test('a pebble tells water, a hit or a whole boat, and never twice', () => {
  const boats = [{ at: 0, long: 2, down: false, cells: [0, 1] }, { at: 40, long: 3, down: true, cells: [40, 49, 58] }];
  const p = L.pond(boats);
  assert.equal(L.toss(p, 80), 'water');
  assert.equal(L.toss(p, 0), 'hit');
  assert.equal(L.toss(p, 0), '');
  assert.equal(L.toss(p, 1), 'found');
  assert.deepEqual([2, 9, 10, 11].map((c) => p.thrown[c]), [1, 1, 1, 1], 'water round it is known now');
  for (const c of [40, 49, 58]) L.toss(p, c);
  assert.ok(L.done(p));
});

test('better players need fewer pebbles, and only use what they can see', () => {
  const random = luck(8);
  const need = L.RIVALS.map(({ skill }) => { let n = 0; for (let i = 0; i < 60; i++) { const p = L.pond(L.scatter(random)); while (!L.done(p)) { const c = L.think(p, skill, random); assert.equal(p.thrown[c], 0); L.toss(p, c); n++; } } return n / 60; });
  assert.ok(need[0] > need[1] + 1 && need[1] > need[2] && need[2] > need[3] + 1, need.join());
});

test('one can lay out the boats, but not on or beside each other', () => {
  const boats = L.ashore();
  assert.equal(L.ready(boats), false);
  assert.equal(L.done(L.pond(boats)), false, 'boats on the shore are not found ones');
  L.lay(boats, 0, 0, false); // cells 0 to 4
  assert.equal(L.nearest(boats, 1, 0, false), 18, 'two rows further down');
  assert.equal(L.nearest(boats, 1, 0, false, 1.5), -1, 'too far away to be meant');
  assert.equal(L.nearest(boats, 0, 1, false), 1, 'its own place does not count');
  for (let i = 1; i < boats.length; i++) { const at = L.nearest(boats, i, 0, false); L.lay(boats, i, at, false); }
  assert.equal(L.ready(boats), true);
  boats.forEach((b, i) => assert.ok(L.free(boats.filter((_, k) => k !== i), b.cells)));
  L.lay(boats, 2, -1, false);
  assert.equal(L.ready(boats), false);
});
