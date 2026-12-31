'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('every level is the same each time, and there is a way from every gate', () => {
  for (let n = 1; n <= 75; n++) {
    const g = L.createLevel(n);
    assert.deepEqual(g, L.createLevel(n));
    const dist = L.field(g, []);
    for (const gate of g.gates) {
      const way = L.route(dist, gate);
      assert.equal(way[way.length - 1], L.GOAL + g.end);
      way.forEach((c, i) => { assert.equal(g.cells[c], L.LAWN); if (i) assert.ok([1, L.COLS].includes(Math.abs(c - way[i - 1]))); });
    }
  }
});

test('the robot gardener saves the cabbages in every level', () => {
  for (let n = 1; n <= 60; n++) {
    const g = L.createLevel(n);
    const s = L.robot(g);
    assert.ok(s.won, `level ${n}`);
    assert.equal(L.score(s), g.target, `level ${n}`);
  }
});

test('without plants nobody can, and later on the same robot fails without a maze', () => {
  const g = L.createLevel(1);
  const s = L.newGame(g);
  while (!s.over) { L.send(g, s); L.step(g, s, []); }
  assert.equal(s.won, false);
  let lost = 0;
  for (let n = 21; n <= 40; n++) if (!L.robot(L.createLevel(n), 0).won) lost++;
  assert.ok(lost >= 14, `${lost} of 20`);
});

test('plants stand in the way, but never close it', () => {
  const g = { ...L.createLevel(1), cells: new Array(L.COLS * L.ROWS).fill(L.LAWN), gates: [0], seeds: 99 };
  const s = L.newGame(g);
  const before = L.route(L.field(g, s.plants), 0).length;
  for (let x = 0; x < L.COLS - 1; x++) assert.ok(L.plant(g, s, 'hedge', 3 * L.COLS + x));
  assert.ok(L.route(L.field(g, s.plants), 0).length > before);
  assert.equal(L.trouble(g, s, 3 * L.COLS + L.COLS - 1), 'closed');
  assert.equal(L.plant(g, s, 'hedge', 3 * L.COLS + L.COLS - 1), false);
  assert.equal(L.trouble(g, s, 0), 'gate');
  assert.equal(L.trouble(g, s, L.GOAL + g.end), 'taken');
  assert.equal(L.trouble(g, s, 3 * L.COLS), 'taken');
  assert.ok(L.plant(g, s, 'daisy', 3 * L.COLS), 'a flower may grow out of a hedge');
  assert.equal(s.plants.filter((p) => p.c === 3 * L.COLS).length, 1);
});

test('who is on the way takes the new way round', () => {
  const g = { ...L.createLevel(1), cells: new Array(L.COLS * L.ROWS).fill(L.LAWN), gates: [2], seeds: 99, waves: [[{ kind: 'snail', at: 0, gate: 0 }]], hard: 50 };
  const s = L.newGame(g);
  L.send(g, s);
  for (let i = 0; i < 60; i++) L.step(g, s, []);
  for (let x = 0; x < L.COLS - 1; x++) L.plant(g, s, 'hedge', 5 * L.COLS + x);
  const seen = new Set();
  for (let i = 0; i < 3000 && s.visitors.length; i++) { L.step(g, s, []); for (const v of s.visitors) { seen.add(v.c); assert.ok(!s.plants.some((p) => p.c === v.c)); } }
  assert.ok(seen.has(5 * L.COLS + L.COLS - 1), 'through the gap');
  assert.equal(s.cabbages, L.CABBAGES - 1);
});

test('plants cost seeds and come back whole until somebody visits', () => {
  const g = L.createLevel(1);
  const s = L.newGame(g);
  const c = g.cells.findIndex((k, i) => k === L.LAWN && i > 16);
  assert.ok(L.plant(g, s, 'daisy', c));
  assert.equal(L.plant(g, s, 'daisy', c), false);
  assert.equal(s.seeds, g.seeds - L.price('daisy', 0));
  assert.ok(L.grow(s, c));
  assert.ok(L.dig(s, c));
  assert.equal(s.seeds, g.seeds);
  L.plant(g, s, 'hedge', c);
  assert.equal(L.grow(s, c), false);
  L.dig(s, c);
  L.plant(g, s, 'daisy', c);
  L.send(g, s);
  L.dig(s, c);
  assert.equal(s.seeds, g.seeds - 5);
});

test('water makes slow, thistles can’t reach butterflies, and helmets hold off petals', () => {
  const g = L.createLevel(4);
  const visit = (kind, plant) => {
    const s = L.newGame(g);
    const c = g.gates[0] + L.COLS;
    const [x, y] = [c % L.COLS, 1];
    s.visitors = [{ id: 1, kind, c: c - L.COLS, n: c, t: 1, life: 30, full: 30, slow: 0, hit: 0, x: x + 0.5, y: y + 0.5 }];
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
