'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('from every side, right is right and away is away', () => {
  for (let q = 0; q < 4; q++) {
    const s = L.newGame(1, 3);
    s.piece = { kind: 0, cells: [[0, 0, 0]], x: 1, y: 8, z: 1 };
    assert.ok(L.move(s, q, 1, 0));
    assert.deepEqual([s.piece.x - 1, s.piece.z - 1], L.RIGHT[q]);
    assert.ok(L.move(s, q, -1, 1));
    assert.deepEqual([s.piece.x - 1, s.piece.z - 1], L.AWAY[q]);
    // Right, up and towards the player are always the same hand.
    const [[a, b], [c, d]] = [L.RIGHT[q], L.AWAY[q]];
    assert.equal(a * d - b * c, -1);
  }
});

test('tipping looks the same from every side', () => {
  // A single block above the middle of a 3-cube, seen as right, up, away.
  const seen = (q, how) => {
    const s = L.newGame(1, 3);
    s.piece = { kind: 3, cells: [[1, 2, 1]], x: 0, y: 6, z: 0 };
    assert.ok(L.turn(s, q, how));
    const [x, y, z] = s.piece.cells[0].map((v) => v - 1);
    return [x * L.RIGHT[q][0] + z * L.RIGHT[q][1], y, x * L.AWAY[q][0] + z * L.AWAY[q][1]].map((v) => v + 0);
  };
  for (let q = 0; q < 4; q++) {
    assert.deepEqual(seen(q, 'side'), [1, 0, 0]);
    assert.deepEqual(seen(q, 'away'), [0, 0, 1]);
  }
});

test('a careful player keeps going in every tower', () => {
  for (let mode = 0; mode < L.MODES.length; mode++) {
    const s = L.newGame(mode, 11);
    for (let i = 0; i < 100 && !s.over; i++) { const { cells, x, z } = L.robot(s); Object.assign(s.piece, { cells, x, z, y: s.high + 1 }); L.drop(s, []); }
    assert.ok(s.layers >= 9, `${L.MODES[mode].name}: ${s.layers}`);
  }
});
