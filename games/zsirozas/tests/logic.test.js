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
const at = (hands, more = {}) => Object.assign(L.deal(3, luck(3)), { hands: hands.map((h) => h.split(' ').map(C)), stock: [], turn: 0, lead: 0, ...more });
const play = (s, ...cards) => cards.forEach((c) => { const m = c === 'stop' ? L.STOP : C(c); assert.ok(L.moves(s).includes(m), c); L.go(s, m); });

test('the last card like the first one takes the trick, and a seven is like any', () => {
  const won = (...cards) => L.winner(cards.map((c, seat) => ({ seat, card: C(c) })));
  assert.equal(won('09', '19', '0K', '0A'), 1);
  assert.equal(won('010', '110', '07', '19'), 2);
  assert.equal(won('010', '110', '07', '210'), 3);
  assert.equal(won('07', '1A', '09', '010'), 0);
  assert.equal(won('07', '17', '09', '010'), 1);
});

test('the leader may go on with a card that fits when the others would take it', () => {
  const s = at(['0A 27 0K', '1A 08 18', '09 19 29', '0U 1U 2U']);
  play(s, '0A', '1A', '09', '0U');
  assert.equal(s.phase, 'more');
  assert.deepEqual(L.moves(s), [C('27'), L.STOP]);
  play(s, '27', '08', '19', '1U');
  assert.deepEqual([s.points, s.turn, s.trick.length], [[20, 0], 0, 0]);
  const q = at(['0A 27', '1A 08', '09 19', '0U 1U']);
  play(q, '0A', '1A', '09', '0U', 'stop');
  assert.deepEqual([q.points, q.turn], [[0, 20], 1]);
});

test('hands are filled up from the stock, the winner first', () => {
  const s = L.deal(3, luck(8));
  const top = s.stock[s.stock.length - 1];
  for (let i = 0; i < 4; i++) L.go(s, L.moves(s).filter((c) => c >= 0)[0]);
  if (s.phase === 'more') L.go(s, L.STOP);
  assert.deepEqual(s.hands.map((h) => h.length), [4, 4, 4, 4]);
  assert.ok(s.hands[s.turn].includes(top));
  assert.equal(s.stock.length, 12);
});

test('whole deals: 80 points of fat, one winning pair, and thinking pays', () => {
  const score = [0, 0];
  deals(60, (s) => {
    assert.equal(s.points[0] + s.points[1], 80);
    assert.equal(s.past.length, 32);
    assert.ok(s.worth >= 1 && s.worth <= 3);
    score[s.winners[0] % 2] += s.worth;
  }, (seat) => (seat % 2 ? { games: 0, slip: 0.2 } : { games: 40, ms: 9000 }));
  assert.ok(score[0] > score[1], score.join());
});
