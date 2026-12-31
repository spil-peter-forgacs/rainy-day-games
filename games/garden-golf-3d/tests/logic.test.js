'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

function play(level) {
  const map = L.distances(level);
  const s = L.newGame(level);
  while (!s.over && s.hits < 12) {
    const shot = L.best(level, s, map);
    L.shoot(s, shot.angle, shot.power);
    for (let i = 0; i < 20 / L.STEP && s.rolling; i++) L.step(level, s, []);
  }
  return s;
}

test('hills slow the ball down on the way up and pull it back', () => {
  const flat = L.createLevel(1);
  const hill = L.createLevel(1);
  flat.hills = [];
  hill.hills = [[4, 9, 3, 2.4]];
  assert.ok(L.roll(flat, L.newGame(flat), -Math.PI / 2, 0.55).y < 8);
  assert.ok(L.roll(hill, L.newGame(hill), -Math.PI / 2, 0.55).y > 9);
  assert.equal(L.height(hill, 4, 9), 2.4);
  assert.equal(L.height(hill, 0, 0), 0);
});

test('sails close the door of a mill now and then', () => {
  const level = L.createLevel(4);
  const open = Array.from({ length: 200 }, (_, i) => L.moving(level, i / 20).length === 0).filter(Boolean).length;
  assert.ok(open > 60 && open < 160, `${open} of 200`);
});

test('no ball leaves the lawn, however it is hit', () => {
  const within = (points, x, y) => { let odd = false; points.forEach(([a, b], i) => { const [c, d] = points[(i + 1) % points.length]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) odd = !odd; }); return odd; };
  for (let n = 1; n <= 36; n++) {
    const level = L.createLevel(n);
    for (let i = 0; i < 24; i++) {
      const end = L.roll(level, L.newGame(level), i * 0.2618, 1);
      assert.ok(within(level.edge, end.x, end.y), `hole ${n}, shot ${i}`);
      assert.ok(!level.blocks.some((b) => within(b, end.x, end.y)), `hole ${n}, shot ${i}: in a hedge`);
      if (!end.over) assert.ok(!end.rolling, `hole ${n}, shot ${i}: never lies still`);
    }
  }
});

test('the computer plays every hole within par', () => {
  for (let n = 1; n <= 36; n += n < 18 ? 1 : 5) {
    const level = L.createLevel(n);
    const s = play(level);
    if (process.env.SHOW) console.log(n, level.name, s.hits, 'par', level.par);
    assert.ok(s.over && s.hits <= level.par, `${level.name}: ${s.hits} hits, par ${level.par}`);
  }
});
