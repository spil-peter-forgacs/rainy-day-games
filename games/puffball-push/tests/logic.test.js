'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('mazes have no dead ends, nobody is shut in, and the corners are free', () => {
  for (let n = 1; n <= 80; n++) {
    const { grid, people } = L.createLevel(n);
    assert.ok(L.roomy(grid, 1), `level ${n}`);
    assert.ok(L.roomy(grid.map((c) => (c === L.BUSH ? 0 : c))), `level ${n} without bushes`);
    for (const p of people) assert.equal(grid[p.cell], 0);
    assert.deepEqual(L.createLevel(n), L.createLevel(n));
  }
});

const wins = (n, skill, games = 12) => { let won = 0; for (let i = 0; i < games; i++) if (L.robot(L.createLevel(n), i * 31 + n, skill).over === 'won') won++; return won; };

test('every level can be won, and rounds come to an end', () => {
  for (let n = 1; n <= 40; n += 3) assert.ok(wins(n, 1, 24) >= 4, `level ${n}`);
  let long = 0;
  for (let n = 1; n <= 40; n++) if (L.robot(L.createLevel(n), n, 0.7).time >= 239) long++;
  assert.ok(long <= 2, `${long} rounds without an end`);
});

test('the others get better from level to level', () => {
  const [early, late] = [[3, 4, 5, 6], [40, 44, 48, 52]].map((list) => list.reduce((sum, n) => sum + wins(n, 0.5), 0));
  assert.ok(early > late, `${early} against ${late}`);
});

/** A game without luck: an empty field, two people, and balls where the test wants them. */
function field(ball, more = {}) {
  const level = { level: 1, grid: new Array(L.W * L.H).fill(0), balls: 0, wait: 99, people: [{ who: 'duck', cell: L.at(0, 5), lives: 2 }, { who: 'frog', cell: L.at(8, 10), lives: 1 }], ...more };
  const s = L.begin(level, L.rng(1));
  s.balls = [{ id: 99, cell: ball, to: ball, f: 0, d: -1, fuse: 0, by: -1, born: 0 }];
  s.people[1].rest = 99;
  return s;
}
const go = (s, seconds) => { const events = []; for (let t = 0; t < seconds; t += L.STEP) L.step(s, events); return events; };

test('a pushed ball rolls to the wall and bursts there', () => {
  const s = field(L.at(1, 5));
  s.people[0].once = 1;
  const events = go(s, L.FUSE + 0.1);
  assert.deepEqual(events.map((e) => e.type), ['push', 'stop', 'burst']);
  assert.equal(events[2].cell, L.at(8, 5));
  assert.equal(events[2].cells.length, 1 + 3 * L.REACH);
  assert.equal(s.people[0].lives, 2);
});

test('whoever it meets sneezes at once, and the last one wins', () => {
  const s = field(L.at(1, 5), { people: [{ who: 'duck', cell: L.at(0, 5), lives: 2 }, { who: 'frog', cell: L.at(6, 5), lives: 1 }] });
  s.people[0].once = 1;
  const events = go(s, 1.2);
  assert.deepEqual(events.map((e) => e.type), ['push', 'burst', 'out', 'won']);
});

test('a ball that can’t roll hisses, and bushes are blown away', () => {
  const s = field(L.at(1, 5));
  s.grid[L.at(2, 5)] = L.BUSH;
  s.people[0].once = 1;
  const events = go(s, L.FUSE + 0.1);
  assert.deepEqual(events.map((e) => e.type), ['hiss', 'bush', 'burst', 'sneeze']);
  assert.equal(s.grid[L.at(2, 5)], 0);
  assert.equal(s.people[0].lives, 1);
});
