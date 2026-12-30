'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const COLORS = [0, 1, 2, 3, 4, 5];

/** A garden with this caterpillar body already on the path, front first. */
function garden(row, from = 20, charms = {}) {
  const level = L.makeLevel(1, 0.3);
  const state = L.copy(level.start);
  Object.assign(state, { coming: false, now: 0, next: 0 });
  state.b = [{ c: L.HEAD, s: from + 1, w: 1, k: 0 }].concat(row.map((c, i) => ({ c, s: from - i, w: 1, k: charms[i] || 0 })));
  return { level, state };
}

/** Lands a berry in front of body ball `index` and lets things settle. */
function drop({ level, state }, index, c, seconds = 3) {
  const { s } = state.b[index];
  state.b.splice(index, 0, { c, s: s + 0.5, w: 0, k: 0, x: 0, y: 0 });
  state.chain = 0;
  const events = [];
  for (let i = 0; i < seconds * 60; i++) L.step(level, state, events);
  return events.filter((e) => e.type === 'pop');
}
const body = (state) => state.b.map((b) => b.c);

test('three of a colour pop, two do not', () => {
  let g = garden([1, 0, 0, 2]);
  assert.equal(drop(g, 2, 0).length, 1);
  assert.deepEqual(body(g.state), [L.HEAD, 1, 2]);
  g = garden([1, 0, 2]);
  assert.equal(drop(g, 2, 0).length, 0);
  assert.deepEqual(body(g.state), [L.HEAD, 1, 0, 0, 2]);
});

test('matching ends are pulled together and can pop in a chain', () => {
  const g = garden([3, 1, 1, 0, 0, 1, 2, 2]);
  const pops = drop(g, 4, 0);
  assert.deepEqual(pops.map((p) => [p.chain, p.balls.length]), [[1, 3], [2, 3]]);
  assert.deepEqual(body(g.state), [L.HEAD, 3, 2, 2]);
});

test('without a match the front part waits for the rest', () => {
  const g = garden([3, 1, 0, 0, 2, 2]);
  const before = g.state.b[0].s;
  drop(g, 3, 0, 1);
  const gap = g.state.b[2].s - g.state.b[3].s;
  assert.ok(gap > 1.5, `gap ${gap}`);
  assert.ok(g.state.b[0].s >= before);
});

test('charms: nap stops, wind blows back, burst takes neighbours', () => {
  const place = (kind) => {
    const g = garden([3, 1, 0, 0, 2, 1], 20, { 2: kind });
    const tail = g.state.b[6].s;
    drop(g, 3, 0, 2);
    return { left: g.state.b.length - 1, moved: g.state.b[g.state.b.length - 1].s - tail };
  };
  assert.ok(place(0).moved > 0.4);
  assert.ok(place(L.NAP).moved < 0.1);
  assert.ok(place(L.WIND).moved < -3);
  assert.ok(place(L.BURST).left < 3);
});

test('berries of a colour that is gone are replaced', () => {
  const g = garden([1, 0, 0, 2]);
  drop(g, 2, 0);
  assert.ok([1, 2].includes(g.state.now) && [1, 2].includes(g.state.next));
});

test('reaching the cabbage loses, an empty body wins', () => {
  const lost = garden([1, 2], 45);
  const events = [];
  for (let i = 0; i < 60 * 60 && !lost.state.lost; i++) L.step(lost.level, lost.state, events);
  assert.ok(lost.state.lost);
  const won = garden([0, 0]);
  drop(won, 2, 0);
  assert.ok(won.state.won);
});

test('a shot lands where the aim line says', () => {
  const level = L.createLevel(8);
  const state = L.copy(level.start);
  while (state.coming) L.step(level, state, []);
  for (let a = 0; a < 6.28; a += 0.05) {
    const aim = L.trace(level, state, a);
    const now = L.copy(state);
    const size = now.b.length;
    L.shoot(level, now, a);
    while (now.fly) L.step(level, now, []);
    assert.equal(now.b.length > size, !!aim.hit);
  }
});

test('the path keeps clear of itself and the mole', () => {
  for (let n = 1; n <= 12; n++) {
    const { path } = L.makeLevel(n, 1);
    for (let s = 0; s < path.length; s += 0.4) {
      const [x, y] = L.at(path, s);
      assert.ok(x > 0.25 && x < L.W - 0.25 && y > 0.25 && y < L.H - 0.25, `level ${n} at ${s}`);
      assert.ok(Math.hypot(x - path.mole.x, y - path.mole.y) > 1.7, `mole in level ${n}`);
      for (let t = s + 3; t < path.length; t += 0.4) {
        const [u, v] = L.at(path, t);
        assert.ok(Math.hypot(x - u, y - v) > 1.3, `level ${n}: ${s.toFixed(1)} and ${t.toFixed(1)}`);
      }
    }
  }
});

test('the robot saves the cabbage at a human pace, with the berries promised', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 12, 25, 48, 77, 110, 160, 200, 260]) {
    const level = L.createLevel(n);
    assert.ok(level.start.b.slice(1).every((b) => COLORS.includes(b.c)));
    const results = [L.robot(level), L.robot(level, true)];
    assert.ok(results.every((r) => r.won), `level ${n}`);
    assert.equal(Math.min(...results.map((r) => r.shots)), level.target, `level ${n}`);
  }
});

test('a garden settles between shots', () => {
  const level = L.createLevel(9);
  const state = L.copy(level.start);
  assert.ok(!L.settled(state));
  while (state.coming) L.step(level, state, []);
  assert.ok(L.settled(state));
  L.shoot(level, state, L.bestShot(level, state).angle);
  assert.ok(!L.settled(state));
  for (let i = 0; i < 180; i++) L.step(level, state, []);
  assert.ok(L.settled(state));
});
