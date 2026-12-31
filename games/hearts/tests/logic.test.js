'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const decide = require('../../../shared/cardmind.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
/** Plays whole deals and checks that nobody is shown what he can't know, and that every move is allowed. */
function deals(count, check, skill = () => ({ games: 12, ms: 9000 })) {
  const random = luck(41);
  let last = null;
  for (let n = 0; n < count; n++) {
    const s = L.deal(n % 4, random, last);
    for (let steps = 0; L.turn(s) >= 0; steps++) {
      assert.ok(steps < 900);
      const seat = L.turn(s);
      const view = L.view(s, seat);
      assert.ok(view.hands.every((h, p) => (h === null) === (p !== seat)));
      const move = decide(L, view, seat, { ...skill(seat), random });
      assert.ok(L.moves(s).includes(move), `${s.phase} ${move}`);
      L.go(s, move);
    }
    check(s, n);
    last = s;
  }
}
const C = (text) => 'shcd'.indexOf(text[0]) * 13 + '23456789TJQKA'.indexOf(text[1]);
const at = (hands, more = {}) => Object.assign(L.deal(3, luck(3)), { phase: 'play', give: [[], [], [], []], hands: hands.map((h) => h.split(' ').map(C)), turn: 0, lead: 0, past: [{ seat: 0, card: C('c2') }], ...more });

test('three cards go on, to another neighbour in every deal, and not at all in the fourth', () => {
  let s = L.deal(0, luck(9));
  const before = s.hands.map((h) => h.slice());
  while (s.phase === 'pass') L.go(s, L.ideas(s)[0]);
  assert.deepEqual(s.hands.map((h) => h.length), [13, 13, 13, 13]);
  assert.ok(s.give[0].every((c) => before[0].includes(c) && s.hands[1].includes(c)));
  assert.ok(s.hands[s.turn].includes(L.FIRST));
  for (let i = 1; i < 4; i++) s = L.deal(0, luck(9), s);
  assert.equal(s.phase, 'play');
});

test('a chosen card can be taken back', () => {
  const s = L.deal(0, luck(9));
  while (s.turn) L.go(s, L.ideas(s)[0]);
  const c = s.hands[0][0];
  L.go(s, c);
  assert.deepEqual(s.give[0], [c]);
  L.go(s, c);
  assert.deepEqual(s.give[0], []);
});

test('hearts only lead when they are open, and suits must be followed', () => {
  const s = at(['h2 h9 d4', 'd9 hA', 'sQ dA', 'h3 h4']);
  assert.deepEqual(L.moves(s), [C('d4')]);
  L.go(s, C('d4'));
  assert.deepEqual(L.moves(s), [C('d9')]);
  L.go(s, C('d9'));
  L.go(s, C('dA'));
  L.go(s, C('h3'));
  assert.deepEqual([s.turn, s.points[2], s.open], [2, 1, true]);
});

test('no bad points in the first trick', () => {
  const s = at(['c2 c3', 'sQ h4 d5', 'c4 c5', 'c6 c7'], { past: [] });
  assert.deepEqual(L.moves(s), [C('c2')]);
  L.go(s, C('c2'));
  assert.deepEqual(L.moves(s), [C('d5')]);
});

test('whole deals bring 26 points, or 26 for the three others', () => {
  deals(24, (s) => {
    const sum = s.points.reduce((a, b) => a + b, 0);
    assert.equal(sum, s.moon >= 0 ? 78 : 26);
    assert.equal(new Set(s.past.map((t) => t.card)).size, 52);
  }, () => ({ games: 5, ms: 9000 }));
});
