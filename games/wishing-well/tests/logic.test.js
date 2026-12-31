'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('a full layer goes and what lies above comes down', () => {
  const s = L.newGame(0, 1);
  for (let i = 0; i < 15; i++) s.cells[i] = 1; // one gap at x 3, z 3
  s.cells[16] = 2;
  s.piece = { kind: 0, cells: [[0, 0, 0]], x: 3, y: 5, z: 3 };
  const events = [];
  L.drop(s, events);
  assert.deepEqual(events[1].gone, [0]);
  assert.equal(s.layers, 1);
  assert.equal(s.cells[0], 2);
  assert.equal(s.cells.filter(Boolean).length, 1);
  assert.equal(s.cells.length, 16 * 9);
});

test('pieces turn round all three axes and stay whole; four quarters bring them back', () => {
  for (let kind = 0; kind < L.KINDS.length; kind++) for (const axis of [0, 1, 2]) for (const way of [1, -1]) {
    const s = L.newGame(2, 3);
    s.piece = { kind, cells: L.KINDS[kind].cells, x: 1, y: 4, z: 1 };
    const before = JSON.stringify(s.piece);
    for (let i = 0; i < 4; i++) { assert.ok(L.turn(s, axis, way)); assert.equal(new Set(L.blocks(s.piece).map(String)).size, L.KINDS[kind].cells.length); }
    assert.equal(JSON.stringify(s.piece), before);
  }
});

test('at a wall a piece steps aside to turn, and it never leaves the well', () => {
  const s = L.newGame(0, 2);
  s.piece = { kind: 3, cells: [[1, 0, 1], [1, 1, 1], [1, 2, 1]], x: -1, y: 2, z: 0 };
  assert.ok(L.turn(s, 2));
  assert.ok(L.blocks(s.piece).every(([x]) => x >= 0 && x < 4));
  for (let i = 0; i < 9; i++) L.move(s, 1, 0);
  assert.equal(Math.max(...L.blocks(s.piece).map(([x]) => x)), 3);
});

test('left alone the well fills up and the game ends', () => {
  const s = L.newGame(1, 5);
  for (let i = 0; i < 60 * 900 && !s.over; i++) L.tick(s, 1 / 60, []);
  assert.ok(s.over);
});

test('a careful player keeps going in every well', () => {
  for (let mode = 0; mode < 3; mode++) {
    const s = L.newGame(mode, 11);
    let pieces = 0;
    while (!s.over && pieces < 130) { const { cells, x, z } = L.robot(s); Object.assign(s.piece, { cells, x, z, y: s.high + 1 }); L.drop(s, []); pieces++; }
    if (process.env.SHOW) console.log(L.MODES[mode].name, pieces, 'pieces', s.layers, 'layers', s.score, 'points');
    assert.ok(s.layers >= 9, `${L.MODES[mode].name}: ${s.layers} layers with ${pieces} pieces`);
  }
});
