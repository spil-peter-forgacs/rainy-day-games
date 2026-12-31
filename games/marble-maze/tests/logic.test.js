'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('calm hands roll the marble home in every maze, without a fall', () => {
  for (let n = 1; n <= 60; n++) {
    const maze = L.createLevel(n);
    const s = L.robot(maze);
    assert.ok(s.over && !s.falls, `level ${n}`);
  }
  assert.deepEqual(L.createLevel(61).walls, L.createLevel(61).walls);
});

test('holes grow in number, stay inside, and never lie at the start or the goal', () => {
  assert.equal(L.createLevel(1).holes.length, 0);
  for (let n = 2; n <= 80; n++) {
    const m = L.createLevel(n);
    assert.ok(m.holes.length > 0);
    for (const [x, y] of m.holes) {
      assert.ok(x > 0 && y > 0 && x < m.cols && y < m.rows);
      for (const p of [m.start, m.goal, ...m.rings]) assert.ok(Math.hypot(x - p[0], y - p[1]) > L.HOLE + 0.1, `level ${n}`);
    }
  }
});

const empty = { cols: 6, rows: 6, walls: [[0, 0, 6, 0], [0, 6, 6, 6], [0, 0, 0, 6], [6, 0, 6, 6], [3, 0, 3, 6]], holes: [], rings: [], start: [1, 1], goal: [5, 5] };
test('the marble rolls where the board tilts and never through a wall', () => {
  const s = L.newGame(empty);
  for (let i = 0; i < 1200; i++) { L.step(empty, s, [1, 0.3]); assert.ok(s.x < 3 - L.R && s.y < 6 - L.R); }
  assert.ok(s.x > 2.5);
});

test('a hole swallows it, and it comes back at the last ring', () => {
  const maze = { ...empty, walls: [], holes: [[3.5, 1]], rings: [[2, 1]] };
  const s = L.newGame(maze);
  const seen = [];
  for (let i = 0; i < 1200 && !seen.includes('back'); i++) { const e = []; L.step(maze, s, [0.5, 0], e); seen.push(...e.map((x) => x.type)); }
  assert.deepEqual(seen, ['ring', 'fall', 'back']);
  assert.deepEqual([s.x, s.y, s.falls], [2, 1, 1]);
});
