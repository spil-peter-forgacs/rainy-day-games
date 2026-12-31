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
const C = (text) => (+text[0]) * 8 + ['A', '10', 'K', 'O', 'U', '9', '8', '7'].indexOf(text.slice(1));
const at = (hands, top, more = {}) => Object.assign(L.deal(3, luck(3)), { hands: hands.map((h) => h.split(' ').map(C)), pile: [C(top)], suit: L.suit(C(top)), turn: 0, ...more });

test('same suit, same rank or an over fits', () => {
  const s = at(['0K 1K 29 3O 38', '09', '19', '39'], '0U');
  assert.deepEqual(L.moves(s), [C('0K'), C('3O'), L.DRAW]);
  L.go(s, C('3O'));
  assert.equal(s.phase, 'suit');
  L.go(s, L.SUIT + 2);
  assert.deepEqual([s.suit, s.turn], [2, 1]);
});

test('sevens add up until somebody has none', () => {
  const s = at(['07 09', '17 1K', '29 28', '39 38'], '0U');
  L.go(s, C('07'));
  assert.deepEqual(L.moves(s), [C('17'), L.DRAW]);
  L.go(s, C('17'));
  assert.equal(s.take, 4);
  assert.deepEqual(L.moves(s), [L.DRAW]);
  L.go(s, L.DRAW);
  assert.deepEqual([s.hands[2].length, s.take, s.turn], [6, 0, 3]);
});

test('an ace makes the next one sit out, unless he has one too', () => {
  const s = at(['0A 09', '1K 18', '29 2A', '39 38'], '0U');
  L.go(s, C('0A'));
  L.go(s, L.DRAW);
  assert.deepEqual([s.hands[1].length, s.skip, s.turn], [2, false, 2]);
});

test('the first without cards wins one point for each card that is left', () => {
  const s = at(['0K', '1K 18', '29 2A 28', '39'], '0U');
  L.go(s, C('0K'));
  assert.deepEqual([s.phase, s.winners, s.worth], ['done', [0], 6]);
});

test('whole deals keep all 32 cards', () => {
  deals(80, (s) => {
    assert.equal(new Set(s.hands.flat().concat(s.pile, s.stock)).size, 32);
    assert.equal(s.worth, s.hands.reduce((n, h) => n + h.length, 0));
  });
});
