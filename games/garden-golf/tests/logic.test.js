'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const bare = (more) => ({ tee: [5, 12], cup: [5, 2], lines: [[1, 1, 9, 1], [9, 1, 9, 14], [9, 14, 1, 14], [1, 14, 1, 1]], rocks: [], mushrooms: [], sand: [], water: [], slopes: [], mills: [], gates: [], moles: [], lively: false, ...more });
const hit = (level, angle, power) => L.roll(level, L.newGame(level), angle, power);
const UP = -Math.PI / 2;

test('a ball rolls, bounces and drops into the cup when it is not too fast', () => {
  const level = bare({ cup: [8, 8] });
  const soft = hit(level, UP, 0.3);
  assert.ok(soft.y < 11 && soft.y > 5 && Math.abs(soft.x - 5) < 1e-9);
  assert.ok(hit(level, UP, 0.6).y < soft.y);
  assert.ok(hit(level, UP, 1).y > 1.2);
  assert.ok(hit(bare({ cup: [5, 9] }), UP, 0.5).over);
  assert.ok(!hit(bare({ cup: [5, 10] }), UP, 1).over);
});

test('water costs a hit and brings the ball back, sand holds it, moles carry it on', () => {
  const wet = hit(bare({ water: [[5, 8, 1, 1]] }), UP, 0.8);
  assert.deepEqual([wet.x, wet.y, wet.hits, wet.wet], [5, 12, 2, true]);
  assert.ok(hit(bare({ sand: [[5, 9, 2, 2]] }), UP, 0.7).y > hit(bare(), UP, 0.7).y + 1);
  assert.ok(hit(bare({ moles: [[5, 9, 2, 5]] }), UP, 0.7).x < 3);
});

test('no ball leaves the lawn, however it is hit', () => {
  for (let n = 1; n <= 36; n++) {
    const level = L.createLevel(n);
    for (let i = 0; i < 40; i++) {
      const end = hit(level, i * 0.157, 1);
      let odd = false; // inside the outline?
      level.edge.forEach(([x, y], k) => { const [u, v] = level.edge[(k + 1) % level.edge.length]; if ((y > end.y) !== (v > end.y) && end.x < ((u - x) * (end.y - y)) / (v - y) + x) odd = !odd; });
      assert.ok(odd, `hole ${n}: ${end.x.toFixed(1)}, ${end.y.toFixed(1)}`);
    }
  }
});

test('the computer plays every hole below par', () => {
  for (let n = 1; n <= L.HOLES.length; n++) {
    const level = L.createLevel(n);
    const map = L.distances(level);
    const state = L.newGame(level);
    while (!state.over && state.hits < 8) { const shot = L.best(level, state, map); L.shoot(state, shot.angle, shot.power); while (state.rolling) L.step(level, state, []); }
    assert.ok(state.over && state.hits < level.par, `hole ${n}: ${state.hits} hits, par ${level.par}`);
  }
});
