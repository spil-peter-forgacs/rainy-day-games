'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('every level is the same each time, and its paths lead from the edge to the cabbages', () => {
  for (let n = 1; n <= 75; n++) {
    const g = L.createLevel(n);
    assert.deepEqual(g, L.createLevel(n));
    for (const path of g.paths) {
      assert.ok(path[0] < L.COLS);
      assert.equal(path[path.length - 1], (L.ROWS - 1) * L.COLS + g.end);
      path.forEach((c, i) => { assert.equal(g.cells[c], L.PATH); if (i) assert.ok([1, L.COLS].includes(Math.abs(c - path[i - 1]))); });
    }
  }
});

test('the robot gardener saves the cabbages in every level, and without plants nobody can', () => {
  for (let n = 1; n <= 60; n++) {
    const g = L.createLevel(n);
    const s = L.robot(g);
    assert.ok(s.won, `level ${n}`);
    assert.equal(L.score(s), g.target, `level ${n}`);
  }
  const g = L.createLevel(1);
  const s = L.newGame(g);
  while (!s.over) { L.send(g, s); L.step(g, s, []); }
  assert.equal(s.won, false);
});

test('plants cost seeds, only grow on the lawn, and come back whole until somebody visits', () => {
  const g = L.createLevel(1);
  const s = L.newGame(g);
  const c = g.cells.indexOf(L.LAWN);
  assert.equal(L.plant(g, s, 'daisy', g.paths[0][3]), false);
  assert.ok(L.plant(g, s, 'daisy', c));
  assert.equal(L.plant(g, s, 'daisy', c), false);
  assert.equal(s.seeds, g.seeds - 10);
  assert.ok(L.grow(s, c));
  assert.ok(L.dig(s, c));
  assert.equal(s.seeds, g.seeds);
  L.plant(g, s, 'daisy', c);
  L.send(g, s);
  L.dig(s, c);
  assert.equal(s.seeds, g.seeds - 3);
});

test('water makes slow, thistles can’t reach butterflies, and helmets hold off petals', () => {
  const g = L.createLevel(4);
  const [x, y] = [g.paths[0][4] % L.COLS, Math.floor(g.paths[0][4] / L.COLS)];
  const visit = (kind, plant) => {
    const s = L.newGame(g);
    s.visitors = [{ id: 1, kind, path: 0, d: 4, life: 30, full: 30, slow: 0, hit: 0, x: x + 0.5, y: y + 0.5 }];
    s.plants = [{ kind: plant, c: 0, x: x + 0.5, y: y + 1.2, size: 0, wait: 0, paid: 1, turn: 0 }];
    for (let i = 0; i < 20; i++) L.step(g, s, []);
    return s.visitors[0];
  };
  assert.ok(visit('snail', 'sprinkler').slow > 0);
  assert.ok(visit('snail', 'thistle').life < 30);
  assert.equal(visit('butterfly', 'thistle').life, 30);
  assert.equal(visit('snail', 'daisy').life, 28);
  assert.equal(visit('stout', 'daisy').life, 29);
});
