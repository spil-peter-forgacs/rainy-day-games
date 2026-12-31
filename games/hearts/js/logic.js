/*
 * Rules of Hearts for four, without any drawing. Cards are suit * 13 + rank, suits are spades, hearts, clubs and diamonds,
 * ranks go from two (0) to ace (12).
 *
 * Three cards are passed on first. The two of clubs begins, everybody follows suit if possible, and the highest card of
 * the suit takes the trick. Every heart is a bad point, the queen of spades is thirteen. Who gets all 26 gives them away.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GIVE = -1; // the three cards are chosen
  const GOAL = 50;
  const [SPADES, HEARTS, CLUBS] = [0, 1, 2];
  const QUEEN = 10; // of spades
  const FIRST = CLUBS * 13;
  const suit = (c) => Math.floor(c / 13);
  const rank = (c) => c % 13;
  const worth = (c) => (c === QUEEN ? 13 : suit(c) === HEARTS ? 1 : 0);
  const next = (seat) => (seat + 1) % 4;
  const WAYS = [1, 3, 2, 0]; // to the right, to the left, across, not at all

  function deal(dealer, random = Math.random, last = null) {
    const pack = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pack[i], pack[j]] = [pack[j], pack[i]]; }
    const s = { phase: 'pass', dealer, round: last ? (last.round + 1) % 4 : 0, turn: 0, hands: [0, 1, 2, 3].map((p) => pack.slice(p * 13, p * 13 + 13)), give: [[], [], [], []], got: [[], [], [], []], trick: [], past: [], points: [0, 0, 0, 0], open: false, lacks: [[], [], [], []], winners: null, moon: -1 };
    if (!WAYS[s.round]) start(s); else s.turn = 1;
    return s;
  }
  const copy = (s) => ({ ...s, hands: s.hands.map((h) => h && h.slice()), give: s.give.map((g) => g && g.slice()), got: s.got.map((g) => g && g.slice()), trick: s.trick.slice(), past: s.past.slice(), points: s.points.slice(), lacks: s.lacks.map((l) => l.slice()) });
  const turn = (s) => (s.phase === 'done' ? -1 : s.turn);
  function start(s) { s.phase = 'play'; s.turn = s.hands.findIndex((h) => h && h.includes(FIRST)); s.lead = s.turn; }

  function moves(s) {
    const hand = s.hands[s.turn];
    if (s.phase === 'pass') return s.give[s.turn].length < 3 ? hand : s.give[s.turn].concat(GIVE);
    if (!s.trick.length) {
      if (hand.includes(FIRST)) return [FIRST];
      const plain = hand.filter((c) => suit(c) !== HEARTS);
      return s.open || !plain.length ? hand : plain;
    }
    const same = hand.filter((c) => suit(c) === suit(s.trick[0].card));
    if (same.length) return same;
    // No bad points in the first trick, unless there is nothing else.
    const clean = s.past.length ? hand : hand.filter((c) => !worth(c));
    return clean.length ? clean : hand;
  }
  const ideas = (s) => {
    if (s.phase !== 'pass') return moves(s);
    const left = s.hands[s.turn].filter((c) => !s.give[s.turn].includes(c));
    return s.give[s.turn].length < 3 ? left.sort((a, b) => burden(s.hands[s.turn], b) - burden(s.hands[s.turn], a)).slice(0, 4) : [GIVE];
  };
  /** How much somebody would like to be rid of a card. */
  function burden(hand, c) {
    const many = hand.filter((x) => suit(x) === suit(c)).length;
    if (suit(c) === SPADES) return c === QUEEN ? (many < 5 ? 30 : 4) : rank(c) > 10 ? (many < 5 ? 20 + rank(c) : 3) : -4;
    return rank(c) + (suit(c) === HEARTS ? 2 : 0) + (many < 4 ? 4 : 0);
  }

  function go(s, m) {
    const seat = s.turn;
    if (s.phase === 'pass') {
      const give = s.give[seat];
      if (m !== GIVE) { s.give[seat] = give.includes(m) ? give.filter((c) => c !== m) : give.concat(m); return s; }
      s.turn = next(seat);
      if (seat === 0) { // the player chooses last, then all cards go round at once
        for (let p = 0; p < 4; p++) {
          const to = (p + WAYS[s.round]) % 4;
          s.hands[p] = s.hands[p].filter((c) => !s.give[p].includes(c));
          s.got[to] = s.give[p];
        }
        for (let p = 0; p < 4; p++) s.hands[p] = s.hands[p].concat(s.got[p]);
        start(s);
      }
      return s;
    }
    if (s.trick.length && suit(m) !== suit(s.trick[0].card) && !s.lacks[seat].includes(suit(s.trick[0].card))) s.lacks[seat].push(suit(s.trick[0].card));
    s.hands[seat] = s.hands[seat].filter((c) => c !== m);
    s.trick.push({ seat, card: m });
    if (suit(m) === HEARTS) s.open = true;
    if (s.trick.length < 4) { s.turn = next(seat); return s; }
    const best = winning(s.trick).seat;
    s.points[best] += s.trick.reduce((n, t) => n + worth(t.card), 0);
    s.past.push(...s.trick);
    s.trick = [];
    s.turn = s.lead = best;
    if (!s.hands[best].length) {
      s.moon = s.points.indexOf(26);
      if (s.moon >= 0) s.points = s.points.map((_, p) => (p === s.moon ? 0 : 26));
      s.phase = 'done';
      const low = Math.min(...s.points);
      s.winners = [0, 1, 2, 3].filter((p) => s.points[p] === low);
    }
    return s;
  }
  const winning = (trick) => trick.reduce((b, t) => (suit(t.card) === suit(trick[0].card) && t.card > b.card ? t : b));
  const gain = (s, seat) => (s.points.reduce((n, p) => n + p, 0) - s.points[seat]) / 3 - s.points[seat];

  function view(s, seat) {
    const v = copy(s);
    v.count = s.hands.map((h) => h.length);
    v.hands = s.hands.map((h, p) => (p === seat ? h.slice() : null));
    v.give = s.give.map((g, p) => (p === seat || s.phase === 'pass' && !g.length ? g : s.phase === 'pass' ? g.map(() => -1) : null));
    v.got = s.got.map((g, p) => (p === seat ? g : null));
    return v;
  }
  function fill(v, seat, random) {
    const s = copy(v);
    s.got = [[], [], [], []];
    const known = new Set(v.hands[seat].concat(v.past.map((t) => t.card), v.trick.map((t) => t.card)));
    const cards = Array.from({ length: 52 }, (_, c) => c).filter((c) => !known.has(c));
    const others = [0, 1, 2, 3].filter((p) => p !== seat);
    // What was given away is still there, if it hasn't been played.
    const given = v.phase === 'pass' || !WAYS[v.round] ? [] : v.give[seat].filter((c) => !known.has(c));
    const to = (seat + WAYS[v.round]) % 4;
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    for (let tries = 0; ; tries++) {
      const hands = [[], [], [], []];
      const can = (p, c) => tries > 12 || !v.lacks[p].includes(suit(c));
      given.forEach((c) => hands[to].push(c));
      const list = cards.filter((c) => !given.includes(c)).sort((a, b) => others.filter((p) => can(p, a)).length - others.filter((p) => can(p, b)).length);
      let good = true;
      for (const c of list) {
        const free = others.filter((p) => hands[p].length < v.count[p] && can(p, c));
        if (!free.length) { good = false; break; }
        let r = random() * free.reduce((n, p) => n + v.count[p] - hands[p].length, 0);
        const p = free.find((q) => (r -= v.count[q] - hands[q].length) < 0);
        hands[p === undefined ? free[0] : p].push(c);
      }
      if (!good) { cards.sort(() => random() - 0.5); continue; }
      others.forEach((p) => { s.hands[p] = hands[p]; });
      if (v.phase === 'pass') s.give = v.give.map((g, p) => (p === seat ? g.slice() : g.map((_, i) => s.hands[p][i])));
      else s.give = [[], [], [], []];
      return s;
    }
  }

  function quick(s, random) {
    const me = s.turn;
    const hand = s.hands[me];
    if (s.phase === 'pass') return s.give[me].length < 3 ? ideas(s)[0] : GIVE;
    const can = moves(s);
    if (can.length === 1) return can[0];
    const by = (f) => can.reduce((a, b) => (f(b) > f(a) ? b : a));
    if (!s.trick.length) {
      const queenOut = s.past.some((t) => t.card === QUEEN) || hand.includes(QUEEN);
      return by((c) => -rank(c) - (suit(c) === SPADES && rank(c) > 9 && !queenOut ? 20 : c === QUEEN ? 25 : 0) + (suit(c) === SPADES && rank(c) < 10 && !queenOut ? 5 : 0) + random() * 4);
    }
    const best = winning(s.trick).card;
    const lies = s.trick.reduce((n, t) => n + worth(t.card), 0);
    if (suit(can[0]) !== suit(best)) return by((c) => burden(hand, c) + worth(c) * 3 + (c === QUEEN ? 60 : 0) + random());
    const last = s.trick.length === 3;
    return by((c) => {
      if (c < best) return 20 + rank(c) + (c === QUEEN ? 40 : 0); // the highest that stays below
      if (c === QUEEN) return -60;
      return last && !lies ? 15 + rank(c) - (c > QUEEN && suit(c) === SPADES ? 0 : 0) : -lies * 2 - rank(c) - (suit(c) === SPADES && c > QUEEN && !last ? 15 : 0) + random() * 2;
    });
  }

  return { GIVE, GOAL, SPADES, HEARTS, CLUBS, QUEEN, FIRST, WAYS, suit, rank, worth, next, deal, copy, turn, moves, ideas, go, gain, view, fill, quick, winning };
});
