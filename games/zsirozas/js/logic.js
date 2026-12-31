/*
 * Rules of Zsírozás for four, without any drawing. Seats 0 and 2 play against 1 and 3, seat 0 is the player.
 * Cards are suit * 8 + rank: ace, ten, king, over, under, nine, eight, seven. Suits mean nothing here.
 *
 * The last card with the rank that was led takes the trick, and a seven is as good as any rank. Aces and tens are the fat:
 * ten points each. When the others are winning, the leader may go on with one more matching card, and all play again.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STOP = -1; // the leader lets the trick go
  const GOAL = 5;
  const SEVEN = 7;
  const suit = (c) => Math.floor(c / 8);
  const rank = (c) => c % 8;
  const worth = (c) => (c % 8 < 2 ? 10 : 0);
  const next = (seat) => (seat + 1) % 4;
  const fits = (card, led) => rank(card) === rank(led) || rank(card) === SEVEN;

  function deal(dealer, random = Math.random) {
    const pack = Array.from({ length: 32 }, (_, i) => i);
    for (let i = 31; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pack[i], pack[j]] = [pack[j], pack[i]]; }
    const lead = next(dealer);
    return { phase: 'play', dealer, lead, turn: lead, hands: [0, 1, 2, 3].map((p) => pack.slice(p * 4, p * 4 + 4)), stock: pack.slice(16), trick: [], past: [], points: [0, 0], tricks: [0, 0], last: -1, winners: null, worth: 0 };
  }
  const copy = (s) => ({ ...s, hands: s.hands.map((h) => h && h.slice()), stock: s.stock.slice(), trick: s.trick.slice(), past: s.past.slice(), points: s.points.slice(), tricks: s.tricks.slice() });
  const turn = (s) => (s.phase === 'done' ? -1 : s.turn);
  /** Who takes the trick as it lies. */
  const winner = (trick) => trick.reduce((w, t) => (fits(t.card, trick[0].card) ? t.seat : w), trick[0].seat);

  const moves = (s) => (s.phase === 'more' ? s.hands[s.turn].filter((c) => fits(c, s.trick[0].card)).concat(STOP) : s.hands[s.turn]);
  /** Suits don't matter, so one card of each rank is enough to think about. */
  const ideas = (s) => moves(s).filter((c, i, all) => c < 0 || all.findIndex((x) => x >= 0 && rank(x) === rank(c)) === i);

  function go(s, m) {
    if (m === STOP) { take(s); return s; }
    const seat = s.turn;
    s.hands[seat] = s.hands[seat].filter((c) => c !== m);
    s.trick.push({ seat, card: m });
    s.phase = 'play';
    s.turn = next(seat);
    if (s.trick.length % 4 === 0) {
      const others = winner(s.trick) % 2 !== s.lead % 2;
      if (others && s.hands[s.lead].some((c) => fits(c, s.trick[0].card))) { s.phase = 'more'; s.turn = s.lead; } else take(s);
    }
    return s;
  }
  function take(s) {
    const seat = winner(s.trick);
    s.points[seat % 2] += s.trick.reduce((n, t) => n + worth(t.card), 0);
    s.tricks[seat % 2]++;
    s.last = seat;
    s.past.push(...s.trick.map((t) => t.card));
    const rounds = s.trick.length / 4;
    s.trick = [];
    s.phase = 'play';
    s.lead = s.turn = seat;
    for (let i = 0; i < rounds; i++) for (let k = 0; k < 4 && s.stock.length; k++) s.hands[(seat + k) % 4] = s.hands[(seat + k) % 4].concat(s.stock.pop());
    if (s.hands[seat].length) return;
    const side = s.points[0] === s.points[1] ? seat % 2 : s.points[0] > s.points[1] ? 0 : 1;
    s.phase = 'done';
    s.winners = [side, side + 2];
    s.worth = !s.tricks[1 - side] ? 3 : s.points[1 - side] === 0 ? 2 : 1;
  }
  const gain = (s, seat) => (s.winners.includes(seat) ? 1 : -1) * (s.worth + (s.points[0] + s.points[1] ? Math.abs(s.points[0] - s.points[1]) / 200 : 0));

  function view(s, seat) {
    const v = copy(s);
    v.count = s.hands.map((h) => h.length);
    v.hands = s.hands.map((h, p) => (p === seat ? h.slice() : null));
    v.stock = s.stock.map(() => -1);
    return v;
  }
  function fill(v, seat, random) {
    const s = copy(v);
    const known = new Set(v.hands[seat].concat(v.past, v.trick.map((t) => t.card)));
    const cards = Array.from({ length: 32 }, (_, c) => c).filter((c) => !known.has(c));
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    for (let p = 0; p < 4; p++) if (p !== seat) s.hands[p] = cards.splice(0, v.count[p]);
    s.stock = cards;
    return s;
  }

  function quick(s, random) {
    const me = s.turn;
    const can = moves(s);
    if (can.length === 1) return can[0];
    const by = (f) => can.reduce((a, b) => (f(b) > f(a) ? b : a));
    const fat = s.trick.reduce((n, t) => n + worth(t.card), 0);
    if (s.phase === 'more') return fat < 10 ? STOP : by((c) => (c < 0 ? 0 : 5 - (rank(c) === SEVEN ? 2 : 0)) + random());
    const hand = s.hands[me];
    const same = (c) => hand.filter((x) => rank(x) === rank(c)).length;
    if (!s.trick.length) return by((c) => (rank(c) === SEVEN ? -4 : worth(c) ? -3 + same(c) * 2 : same(c)) + random());
    const friend = winner(s.trick) % 2 === me % 2;
    const last = s.trick.length % 4 === 3;
    return by((c) => {
      const wins = fits(c, s.trick[0].card);
      let v = random() - (rank(c) === SEVEN ? 3 : 0);
      if (wins) v += friend ? -1 : (fat + worth(c)) * (last ? 0.6 : 0.4) - (last || worth(c) === 0 ? 0 : 1.5);
      else v += worth(c) * (friend ? (last ? 0.8 : 0.25) : -0.5);
      return v;
    });
  }

  return { STOP, GOAL, suit, rank, worth, next, fits, deal, copy, turn, winner, moves, ideas, go, gain, view, fill, quick };
});
