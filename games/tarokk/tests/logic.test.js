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
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'S'];
const C = (text) => (ROMAN.includes(text) ? ROMAN.indexOf(text) : 22 + 'shcd'.indexOf(text[0]) * 5 + 'KQRJ1'.indexOf(text[1]));
const at = (hands, called, more = {}) => Object.assign(L.deal(3, luck(3)), { phase: 'play', caller: 0, take: 3, turn: 0, lead: 0, talon: [], called: C(called), hands: hands.map((h) => h.split(' ').map(C)), ...more });

test('the pack is worth 94 points', () => {
  assert.equal(Array.from({ length: 42 }, (_, c) => L.worth(c)).reduce((a, b) => a + b, 0), 94);
});

test('only with an honour one may bid, and always for fewer cards', () => {
  const s = Object.assign(L.deal(3, luck(3)), { hands: ['I II sK', 'II III sQ', 'S III', 'XXI IV'].map((h) => h.split(' ').map(C)), turn: 0, lead: 0 });
  assert.equal(L.moves(s).length, 5);
  L.go(s, L.BID + 2);
  assert.deepEqual(L.moves(s), [L.PASS]);
  L.go(s, L.PASS);
  assert.deepEqual(L.moves(s), [L.PASS, L.BID + 1, L.BID]);
  L.go(s, L.BID + 1);
  L.go(s, L.PASS);
  assert.equal(s.turn, 0);
  L.go(s, L.PASS);
  assert.deepEqual([s.phase, s.caller, s.take, s.room], ['away', 2, 1, [2, 1, 1, 2]]);
});

test('kings and honours stay, tarokks go only when nothing else is left', () => {
  const hand = 'sK sQ XII XXI I h1'.split(' ').map(C);
  assert.deepEqual(L.loose(hand, []), [C('sQ'), C('h1')]);
  assert.deepEqual(L.loose(hand, [C('sQ'), C('h1')]), [C('XII')]);
});

test('the highest missing tarokk below the XXI is called', () => {
  assert.deepEqual(L.calls('XX XIX I'.split(' ').map(C)), [C('XVIII'), C('XX')]);
  assert.deepEqual(L.calls('XVIII I'.split(' ').map(C)), [C('XX')]);
});

test('follow suit, else a tarokk, else anything; the highest tarokk wins', () => {
  const trick = [{ seat: 0, card: C('sQ') }];
  const can = (hand) => L.allowed(hand.split(' ').map(C), trick);
  assert.deepEqual(can('sK s1 XX'), [C('sK'), C('s1')]);
  assert.deepEqual(can('hK V XX'), [C('V'), C('XX')]);
  assert.deepEqual(can('hK d1'), [C('hK'), C('d1')]);
  assert.equal(L.winning(['sQ', 'sK', 'V', 'IV'].map((c, seat) => ({ seat, card: C(c) }))).seat, 2);
});

test('the skíz catches the XXI, and the pagát may win the last trick', () => {
  const s = at(['S I', 'XXI h1', 'XX hK', 'II hQ'], 'XX', { won: [[], [], [], []], tricks: [3, 0, 2, 2] });
  for (const c of ['S', 'XXI', 'XX', 'II', 'I', 'h1', 'hK', 'hQ']) L.go(s, C(c));
  assert.equal(s.phase, 'done');
  const prices = Object.fromEntries(s.list);
  assert.equal(prices['the skíz caught the XXI'], 21);
  assert.equal(prices['the pagát wins the last trick'], 5);
  assert.deepEqual(L.sideOf(s, 0), [0, 2]);
  assert.equal(s.pay.reduce((a, b) => a + b, 0), 0);
});

test('whole deals: every card is somewhere and what one side wins the other pays', () => {
  deals(40, (s) => {
    const cards = s.won.flat().concat(s.away.flat());
    assert.equal(new Set(cards).size, 42);
    assert.equal(s.pay.reduce((a, b) => a + b, 0), 0);
    assert.ok(s.away.flat().every((c) => !L.KINGS.includes(c) && !L.HONOURS.includes(c)));
  });
});
