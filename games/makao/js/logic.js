/*
 * Rules of Makaó for four, without any drawing. Cards are suit * 8 + rank: ace, ten, king, over, under, nine, eight, seven.
 *
 * Lay a card of the same suit or rank, or draw one. A seven makes the next one take two cards, unless he answers with a
 * seven: then it is four, and so on. An ace makes the next one sit out, unless he has an ace. An over fits on
 * everything, and who lays it names the suit. The first without cards wins a point for every card the others still hold.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DRAW = -1; // also: take the cards of a seven, sit out an ace
  const SUIT = 100; // + suit, after an over
  const GOAL = 25;
  const [ACE, OVER, SEVEN] = [0, 3, 7];
  const suit = (c) => Math.floor(c / 8);
  const rank = (c) => c % 8;
  const next = (seat) => (seat + 1) % 4;

  function shuffle(pack, random) { for (let i = pack.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pack[i], pack[j]] = [pack[j], pack[i]]; } return pack; }
  function deal(dealer, random = Math.random) {
    const pack = shuffle(Array.from({ length: 32 }, (_, i) => i), random);
    // The first card should be a plain one.
    const first = pack.findIndex((c, i) => i >= 20 && ![ACE, OVER, SEVEN].includes(rank(c)));
    [pack[20], pack[first]] = [pack[first], pack[20]];
    return { phase: 'play', dealer, turn: next(dealer), hands: [0, 1, 2, 3].map((p) => pack.slice(p * 5, p * 5 + 5)), pile: [pack[20]], stock: pack.slice(21), suit: suit(pack[20]), take: 0, skip: false, seed: Math.floor(random() * 1e9) + 1, steps: 0, lacks: [[], [], [], []], winners: null, worth: 0 };
  }
  const copy = (s) => ({ ...s, hands: s.hands.map((h) => h && h.slice()), pile: s.pile.slice(), stock: s.stock.slice(), lacks: s.lacks.map((l) => l.slice()) });
  const turn = (s) => (s.phase === 'done' ? -1 : s.turn);
  const top = (s) => s.pile[s.pile.length - 1];

  function fits(s, card) {
    if (s.take) return rank(card) === SEVEN;
    if (s.skip) return rank(card) === ACE;
    return rank(card) === OVER || suit(card) === s.suit || rank(card) === rank(top(s));
  }
  function moves(s) {
    if (s.phase === 'suit') return [0, 1, 2, 3].map((q) => SUIT + q);
    return s.hands[s.turn].filter((c) => fits(s, c)).concat(DRAW);
  }

  function draw(s, seat, n) {
    for (let i = 0; i < n; i++) {
      if (!s.stock.length) {
        if (s.pile.length < 2) return;
        // The pile is turned over, all but its top card.
        let k = s.seed;
        s.stock = shuffle(s.pile.slice(0, -1), () => { k = (k * 48271) % 2147483647; return k / 2147483647; });
        s.seed = k;
        s.pile = s.pile.slice(-1);
      }
      s.hands[seat] = s.hands[seat].concat(s.stock.pop());
    }
  }
  function go(s, m) {
    const seat = s.turn;
    if (m >= SUIT) { s.suit = m - SUIT; s.phase = 'play'; s.turn = next(seat); return s; }
    if (++s.steps > 400) { end(s, s.hands.reduce((b, h, p) => (h.length < s.hands[b].length ? p : b), 0)); return s; }
    if (m === DRAW) {
      if (s.skip) s.skip = false; else {
        if (!s.take && !s.lacks[seat].includes(s.suit)) s.lacks[seat].push(s.suit);
        if (s.take) s.lacks[seat] = [];
        draw(s, seat, s.take || 1);
        s.take = 0;
      }
      s.turn = next(seat);
      return s;
    }
    s.hands[seat] = s.hands[seat].filter((c) => c !== m);
    s.pile.push(m);
    s.suit = suit(m);
    if (rank(m) === SEVEN) s.take += 2;
    s.skip = rank(m) === ACE;
    if (!s.hands[seat].length) { end(s, seat); return s; }
    if (rank(m) === OVER) { s.phase = 'suit'; return s; }
    s.turn = next(seat);
    return s;
  }
  function end(s, seat) {
    s.phase = 'done';
    s.winners = [seat];
    s.worth = s.hands.reduce((n, h) => n + h.length, 0);
  }
  const gain = (s, seat) => (s.winners[0] === seat ? 6 + s.worth : -s.worth / 2 - s.hands[seat].length * 0.2);

  function view(s, seat) {
    const v = copy(s);
    v.count = s.hands.map((h) => h.length);
    v.hands = s.hands.map((h, p) => (p === seat ? h.slice() : null));
    v.stock = s.stock.map(() => -1);
    v.seed = 1;
    return v;
  }
  function fill(v, seat, random) {
    const s = copy(v);
    const known = new Set(v.hands[seat].concat(v.pile));
    const cards = shuffle(Array.from({ length: 32 }, (_, c) => c).filter((c) => !known.has(c)), random);
    for (let p = 0; p < 4; p++) {
      if (p === seat) continue;
      // Who has drawn on a suit probably has none of it.
      const [good, bad] = [[], []];
      for (const c of cards) (v.lacks[p].includes(suit(c)) && random() < 0.7 ? bad : good).push(c);
      s.hands[p] = good.concat(bad).slice(0, v.count[p]);
      for (const c of s.hands[p]) cards.splice(cards.indexOf(c), 1);
    }
    s.stock = cards;
    s.seed = Math.floor(random() * 1e9) + 1;
    return s;
  }

  function quick(s, random) {
    const hand = s.hands[s.turn];
    const many = (q) => hand.filter((c) => suit(c) === q && rank(c) !== OVER).length;
    if (s.phase === 'suit') return SUIT + [0, 1, 2, 3].reduce((a, b) => (many(b) > many(a) ? b : a));
    const can = moves(s);
    if (can.length === 1) return DRAW;
    const danger = (s.count && !s.hands[next(s.turn)] ? s.count[next(s.turn)] : (s.hands[next(s.turn)] || []).length) < 3;
    const score = (c) => (c < 0 ? -9 : many(suit(c)) + (rank(c) === OVER ? -3 : 0) + (rank(c) === SEVEN || rank(c) === ACE ? (danger ? 4 : 0.5) : 0) + random() * 1.5);
    return can.reduce((a, b) => (score(b) > score(a) ? b : a));
  }

  return { DRAW, SUIT, GOAL, ACE, OVER, SEVEN, suit, rank, next, deal, copy, turn, top, fits, moves, go, gain, view, fill, quick };
});
