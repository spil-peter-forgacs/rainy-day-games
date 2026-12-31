'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const decide = require('../../../shared/cardmind.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const T = (a, b) => L.TILES.findIndex(([x, y]) => x === Math.min(a, b) && y === Math.max(a, b));

test('tiles go to an end with the same number, turned as needed', () => {
  const s = L.deal(luck(3));
  Object.assign(s, { hands: [[T(2, 5), T(1, 1)], [T(5, 6), T(0, 0)]], turn: 0, line: [{ t: T(2, 2), a: 2, b: 2 }] });
  assert.deepEqual(L.moves(s), [T(2, 5) * 2]);
  L.go(s, T(2, 5) * 2);
  assert.deepEqual([s.line[0].a, s.line[0].b], [5, 2]);
  L.go(s, T(5, 6) * 2);
  assert.deepEqual(L.ends(s), [6, 2]);
});

test('who can’t lay a tile draws, and who is out gets the pips of the other', () => {
  const s = L.deal(luck(3));
  Object.assign(s, { hands: [[T(1, 1)], [T(6, 6), T(3, 4)]], turn: 0, line: [{ t: T(2, 2), a: 2, b: 2 }], stock: [T(0, 2), T(0, 0)] });
  assert.deepEqual(L.moves(s), [L.DRAW]);
  L.go(s, L.DRAW);
  assert.equal(s.turn, 0);
  L.go(s, L.DRAW);
  assert.ok(s.hands[0].includes(T(0, 2)));
  Object.assign(s, { hands: [[T(0, 2)], [T(6, 6), T(3, 4)]], turn: 0 });
  L.go(s, L.moves(s)[0]);
  assert.deepEqual([s.phase, s.winners, s.worth], ['done', [0], 19]);
});

test('the line never overlaps itself, and neighbours touch with the same number', () => {
  const random = luck(12);
  for (let n = 0; n < 60; n++) {
    const s = L.deal(random);
    let first = -1;
    while (L.turn(s) >= 0) { const m = L.quick(s, random); if (m >= 0 && !s.line.length) first = m >> 1; L.go(s, m); }
    s.line.forEach((t, i) => { if (i) assert.equal(s.line[i - 1].b, t.a); });
    for (const wide of [8, 10, 14, 20]) {
      const list = L.lay(s.line, first, wide);
      list.forEach((p, i) => list.slice(i + 1).forEach((q) => assert.ok(Math.abs(p.x - q.x) >= (p.w + q.w) / 2 - 0.01 || Math.abs(p.y - q.y) >= (p.h + q.h) / 2 - 0.01, `deal ${n}, ${wide} wide`)));
      // The middle of the half that joins lies beside the middle of its twin.
      const half = (p, end) => { if (p.a === p.b) return [p.x, p.y]; const k = end ? 0.5 : -0.5; const turn = p.turn || 0; return turn === 90 ? [p.x, p.y + k] : [p.x + (turn ? -k : k), p.y]; };
      list.forEach((p, i) => { if (!i) return; const [a, b] = [half(list[i - 1], true), half(p, false)]; assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.6, `deal ${n}, ${wide} wide, tile ${i}: ${JSON.stringify([list[i - 1], p])}`); });
    }
  }
});

test('nobody is shown the other hand, and thinking pays', () => {
  const random = luck(5);
  const sum = [0, 0];
  for (let n = 0; n < 60; n++) {
    const s = L.deal(random);
    while (L.turn(s) >= 0) { const p = L.turn(s); const v = L.view(s, p); assert.equal(v.hands[1 - p], null); L.go(s, decide(L, v, p, p ? { games: 40, ms: 9000, random } : { games: 0, slip: 0.4, random })); }
    if (s.winners.length) sum[s.winners[0]] += s.worth;
  }
  assert.ok(sum[1] > sum[0] * 1.3, sum.join());
});
