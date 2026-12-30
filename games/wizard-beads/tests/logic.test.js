'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** A dragon with this body already on the path, front first. */
function dragon(row, hold, charms = {}, from = 20) {
  const level = L.makeLevel(1, 0.3);
  const state = L.copy(level.start);
  Object.assign(state, { coming: false, hold });
  state.b = [{ c: L.HEAD, s: from + 1, k: 0 }].concat(row.map((c, i) => ({ c, s: from - i, k: charms[i] || 0 })));
  return { level, state };
}
function swap({ level, state }, i, seconds = 3) {
  const events = [];
  const done = L.swap(level, state, i, events);
  for (let k = 0; k < seconds * 60; k++) L.step(level, state, events);
  return { done, pops: events.filter((e) => e.type === 'pop') };
}
const body = (state) => state.b.map((b) => b.c);

test('a swap trades the bead in hand, three alike pop', () => {
  const g = dragon([1, 0, 2, 0, 1, 2, 2, 1, 1], 0);
  assert.equal(swap(g, 3).pops.length, 1);
  assert.equal(g.state.hold, 2);
  assert.ok(!body(g.state).includes(0));
  assert.equal(g.state.swaps, 1);
  const h = dragon([1, 0, 2, 1, 1, 2, 2, 0, 0], 0);
  assert.equal(swap(h, 3).pops.length, 0);
  assert.deepEqual(body(h.state), [L.HEAD, 1, 0, 0, 1, 1, 2, 2, 0, 0]);
});

test('no swapping with the same colour, the head or a bead that is not out yet', () => {
  const g = dragon([1, 0, 1, 0, 2, 2, 1, 2], 0);
  assert.equal(swap(g, 2, 0).done, false);
  assert.equal(swap(g, 0, 0).done, false);
  g.state.b[8].s = -3;
  assert.equal(swap(g, 8, 0).done, false);
  assert.equal(g.state.swaps, 0);
});

test('matching ends are pulled together and pop in a chain', () => {
  const g = dragon([3, 1, 1, 0, 2, 0, 1, 2, 2, 3, 3], 0);
  assert.deepEqual(swap(g, 5).pops.slice(0, 2).map((p) => [p.chain, p.balls.length]), [[1, 3], [2, 3]]);
});

test('a colour with one or two beads left becomes another one', () => {
  const g = dragon([1, 0, 2, 0, 1, 1, 3, 3, 1, 3], 0);
  swap(g, 3);
  const count = {};
  for (const c of body(g.state).slice(1).concat(g.state.hold)) count[c] = (count[c] || 0) + 1;
  assert.ok(g.state.won || Object.values(count).every((n) => n > 2), JSON.stringify(count));
});

test('charms: nap stops, wind blows back, burst takes neighbours', () => {
  const play = (kind) => {
    const g = dragon([3, 1, 0, 2, 0, 1, 3, 1, 3, 2, 1, 3, 2, 2], 0, { 2: kind });
    const tail = g.state.b.at(-1).s;
    swap(g, 4, 2);
    return { left: g.state.b.length, moved: g.state.b.at(-1).s - tail };
  };
  assert.ok(play(0).moved > 0.4);
  assert.ok(play(L.NAP).moved < 0.1);
  assert.ok(play(L.WIND).moved < -3);
  assert.ok(play(L.BURST).left < play(0).left);
});

test('reaching the tower loses, two beads left win', () => {
  const g = dragon([1, 2, 1, 2, 1, 2], 1, {}, 45);
  for (let i = 0; i < 60 * 60 && !g.state.lost; i++) L.step(g.level, g.state, []);
  assert.ok(g.state.lost);
  const w = dragon([0, 2, 0, 1, 2], 0);
  swap(w, 2, 0);
  assert.ok(w.state.won);
});

test('levels are the same every time, never start with a group, and the robot can win them', () => {
  for (let n = 1; n <= 210; n++) {
    const level = L.createLevel(n);
    assert.deepEqual(level.start, L.createLevel(n).start);
    const row = level.start.b;
    for (let i = 3; i < row.length; i++) assert.ok(!(row[i].c === row[i - 1].c && row[i].c === row[i - 2].c), `level ${n}`);
  }
  for (const n of [1, 5, 20, 47, 88, 131, 171, 200]) {
    const level = L.createLevel(n);
    const end = L.robot(level);
    const calm = L.robot(level, true);
    assert.ok(end.won && calm.won, `level ${n}`);
    assert.equal(Math.min(end.swaps, calm.swaps), level.target);
  }
});
