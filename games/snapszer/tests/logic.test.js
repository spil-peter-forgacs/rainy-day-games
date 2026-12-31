'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const decide = require('../../../shared/cardmind.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const C = (text) => { const suit = 'albh'.indexOf(text[0]); return suit * 6 + ['A', '10', 'K', 'O', 'U', '9'].indexOf(text.slice(1)); };
/** A deal in the middle: seat 0 calls and leads. */
function at(hands, called, more = {}) {
  const s = L.deal(3, luck(1));
  return Object.assign(s, { phase: 'play', caller: 0, turn: 0, lead: 0, hands: hands.map((h) => h.split(' ').map(C)), rest: null, called: C(called), trump: L.suit(C(called)) }, more);
}

test('three cards, a call, and three more: then trump is known and the partner is not', () => {
  const s = L.deal(1, luck(5));
  assert.equal(s.turn, 2);
  assert.deepEqual(s.hands.map((h) => h.length), [3, 3, 3, 3]);
  const m = L.moves(s)[0];
  assert.ok(!s.hands[2].includes(m));
  L.go(s, m);
  assert.deepEqual(s.hands.map((h) => h.length), [6, 6, 6, 6]);
  assert.equal(new Set(s.hands.flat()).size, 24);
  assert.equal(s.trump, L.suit(m));
  assert.equal(s.shown, false);
});

test('one follows suit, beats if possible, else trumps, else throws anything', () => {
  const lies = (...cards) => cards.map((c, i) => ({ seat: i, card: C(c) }));
  const can = (hand, trick, trump = 3) => L.allowed(hand.split(' ').map(C), trick, trump);
  assert.deepEqual(can('aA aU l9 hK', lies('a10')), [C('aA')]);
  assert.deepEqual(can('aO aU l9 hK', lies('a10')), [C('aO'), C('aU')]);
  assert.deepEqual(can('aA aU hK', lies('a10', 'h9')), [C('aA'), C('aU')], 'already trumped: any of the suit');
  assert.deepEqual(can('l9 hK h9', lies('a10', 'hU')), [C('hK')]);
  assert.deepEqual(can('l9 h9', lies('a10', 'hU')), [C('h9')]);
  assert.deepEqual(can('l9 b9', lies('a10', 'hU')), [C('l9'), C('b9')]);
});

test('the partner is known to nobody else until the called card lies there', () => {
  const s = at(['aA a9', 'hA l9', 'b9 bU', 'lU lO'], 'hA');
  assert.equal(L.bond(s, 1, 0), 1);
  assert.equal(L.bond(L.view(s, 2), 2, 0), -1);
  assert.equal(L.bond(L.view(s, 0), 0, 1), 0);
  assert.equal(L.view(s, 0).hands[1], null);
  L.go(s, C('aA'));
  L.go(s, C('hA'));
  assert.equal(s.shown, true);
  assert.deepEqual(L.sideOf(s, 0), [0, 1]);
  assert.equal(L.bond(L.view(s, 0), 0, 1), 1);
});

test('king and over bring twenty, in trumps forty, and only count with a trick', () => {
  const s = at(['hK hO a9', 'hA l9 aA', 'b9 bU lU', 'lO b10 a10'], 'hA');
  L.go(s, C('hK'));
  assert.equal(s.melds[0], 40);
  assert.equal(L.total(s, [0]), 0);
  s.tricks[0] = 1;
  assert.equal(L.total(s, [0]), 40);
  const q = at(['bK bO a9', 'hA l9 aA', 'b9 bU lU', 'lO b10 a10'], 'hA');
  L.go(q, C('bO'));
  assert.equal(q.melds[0], 20);
});

test('66 ends the deal at once, and both partners get the points', () => {
  const s = at(['hK hO', 'hA l9', 'b9 bU', 'lU a10'], 'hA', { points: [30, 0, 40, 0], tricks: [2, 0, 1, 0] });
  L.go(s, C('hK'));
  assert.equal(s.phase, 'done');
  assert.deepEqual(s.winners, [0, 1]);
  assert.equal(s.worth, 1);
  assert.deepEqual([0, 1, 2, 3].map((p) => L.gain(s, p)), [1, 1, -1, -1]);
});

test('a snapszer is lost with the first trick of the others, and kontra doubles', () => {
  const s = at(['a9 aU', 'hA l9', 'aA bU', 'lU a10'], 'hA', { snap: true, kontra: 2 });
  for (const c of ['a9', 'hA', 'aA', 'a10']) { if (L.moves(s).includes(C(c))) L.go(s, C(c)); }
  assert.equal(s.phase, 'play');
  const q = at(['a9 aU', 'l9 hA', 'aA bU', 'lU b10'], 'h9', { snap: true, kontra: 2 });
  q.hands[3] = [C('h9'), C('lU')];
  q.hands[1] = [C('l9'), C('b9')];
  for (const c of ['a9', 'l9', 'aA', 'h9']) L.go(q, C(c));
  assert.equal(q.phase, 'play', 'the partner has trumped');
});

test('whole deals keep to the rules, everybody only knows what can be known, and skill pays', () => {
  const random = luck(77);
  const score = [0, 0, 0, 0];
  for (let n = 0; n < 60; n++) {
    const s = L.deal(n % 4, random);
    while (L.turn(s) >= 0) {
      const seat = L.turn(s);
      const view = L.view(s, seat);
      assert.ok(view.hands.every((h, p) => (h === null) === (p !== seat)));
      const full = L.fill(view, seat, random);
      if (s.phase !== 'call') assert.equal(new Set(full.hands.flat().concat(s.past.map((t) => t.card), s.trick.map((t) => t.card))).size, 24);
      const move = decide(L, view, seat, seat % 2 ? { games: 0, slip: 0.18, random } : { games: 30, ms: 9000, random });
      assert.ok(L.moves(s).includes(move));
      L.go(s, move);
    }
    s.winners.forEach((p) => { score[p] += s.worth; });
    assert.ok(s.worth >= 1);
  }
  assert.ok(score[0] + score[2] > score[1] + score[3], score.join());
});
