'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('the melody grows by one and keeps what was there', () => {
  let game = L.newGame();
  for (let i = 1; i < 60; i++) {
    const next = L.grow(game, 4);
    assert.equal(next.melody.length, i);
    assert.deepEqual(next.melody.slice(0, -1), game.melody);
    game = next;
  }
  assert.ok(game.melody.every((p) => p >= 0 && p < 4));
  assert.ok(!game.melody.some((p, i) => i > 2 && p === game.melody[i - 1] && p === game.melody[i - 2] && p === game.melody[i - 3]));
});

test('playing back: right, round, one second chance, over', () => {
  let game = { ...L.newGame(), melody: [2, 0, 1] };
  let what;
  [game, what] = L.tap(game, 2);
  assert.equal(what, 'right');
  [game, what] = L.tap(game, 3);
  assert.equal(what, 'again');
  assert.equal(game.at, 0);
  for (const [pot, wanted] of [[2, 'right'], [0, 'right'], [1, 'round']]) {
    [game, what] = L.tap(game, pot);
    assert.equal(what, wanted);
  }
  [game, what] = L.tap({ ...game, at: 0 }, 1);
  assert.equal(what, 'over');
  assert.equal(L.score(game), 2);
});

test('melodies speed up, but stay playable', () => {
  assert.ok(L.beat(1) > L.beat(10));
  assert.ok(L.beat(100) >= 0.3);
});
