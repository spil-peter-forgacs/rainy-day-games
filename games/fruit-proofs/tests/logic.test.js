'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** What an expression comes to when the letters have these values. */
const value = (e, v) => (Array.isArray(e) ? e.slice(1).map((x) => value(x, v)).reduce((a, b) => (e[0] === '+' ? a + b : a * b)) : typeof e === 'number' ? e : v[e]);

test('the shortest proofs are as long as the list says', () => {
  for (let n = 1; n <= L.DRAWN; n++) {
    const level = L.createLevel(n);
    const way = L.prove(level, level.start, 60000);
    assert.ok(way, `level ${n}`);
    assert.equal(way.length, L.TARGETS[n - 1], `level ${n}`);
    assert.equal(L.key(way[way.length - 1].next), L.key(level.goal));
  }
});

test('the levels that go on for ever can be proved, too', () => {
  for (let n = L.DRAWN + 1; n <= L.DRAWN + 24; n++) { const level = L.createLevel(n); assert.equal(L.prove(level).length, level.target, `level ${n}`); }
});

test('no law ever changes the value', () => {
  for (let n = 1; n <= L.DRAWN; n++) {
    const level = L.createLevel(n);
    if (level.kind !== 'letters' || level.facts.length) continue;
    const v = { a: 3, b: 7, c: 2, d: 5, m: 4, n: 11, x: 6, y: 9 };
    let lines = [level.start];
    for (let depth = 0; depth < 3; depth++) {
      lines = lines.flatMap((e) => L.moves(e, level).map((m) => { assert.equal(value(m.next, v), value(level.start, v), `${L.key(e)} -> ${L.key(m.next)}`); assert.equal(value(m.from, v), value(m.to, v)); return m.next; })).slice(0, 60);
    }
    assert.equal(value(level.goal, v), value(level.start, v), `level ${n}`);
  }
});

test('turns are true when one really turns', () => {
  const side = (e) => ((e.slice(1).reduce((d, t) => d + (t === 'R' ? 1 : 3), 0) % 4) + 4) % 4;
  for (let n = 1; n <= L.DRAWN; n++) { const level = L.createLevel(n); if (level.kind === 'turn') { assert.equal(side(level.start), side(level.goal)); for (const [l, r] of level.facts) assert.equal(side(l), side(r)); } }
});

test('every part that changes can be tapped', () => {
  for (const n of [1, 9, 12, 16, 27, 33, 40]) {
    const level = L.createLevel(n);
    for (const m of L.moves(level.start, level)) for (const s of m.spots) assert.notEqual(L.at(level.start, s), undefined, `level ${n}`);
  }
});

test('writing is read as one expects', () => {
  assert.equal(L.key(L.read('(a+b)²')), '(* (+ a b) (+ a b))');
  assert.equal(L.key(L.read('2·3'.replace('·', '(') + ')')), '6');
  assert.equal(L.key(L.read('b+a-b')), '(+ a b (* -1 b))');
  assert.equal(L.key(L.norm(['+', 'a', 0])), 'a');
  assert.equal(L.key(L.norm(['*', 1, 'a'])), 'a');
});
