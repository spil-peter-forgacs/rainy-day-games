/*
 * Rules of Snapszer for four, without any drawing. Seats 0 to 3 sit round the table, 0 is the player, and it goes on to
 * the next number. Cards are suit * 6 + rank; ranks are ace, ten, king, over, under, nine from high to low.
 *
 * Everybody gets three cards. The caller names a card: its suit is trump, and who holds it is the partner, secretly,
 * until that card is played. Then three more cards each. One has to follow suit and to beat what lies there, else to
 * trump. King and over of a suit count 20 when one of them is led, 40 in trumps. The first with 66 wins.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WORTH = [11, 10, 4, 3, 2, 0];
  const [PASS, SNAP, KONTRA, REKONTRA] = [-1, -2, -3, -4];
  const GOAL = 7; // points that win the evening
  const suit = (c) => Math.floor(c / 6);
  const rank = (c) => c % 6;
  const worth = (c) => WORTH[c % 6];
  const next = (seat) => (seat + 1) % 4;

  function deal(dealer, random = Math.random) {
    const pack = Array.from({ length: 24 }, (_, i) => i);
    for (let i = 23; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pack[i], pack[j]] = [pack[j], pack[i]]; }
    const caller = next(dealer);
    return {
      phase: 'call', dealer, caller, turn: caller, hands: [0, 1, 2, 3].map((p) => pack.slice(p * 3, p * 3 + 3)), rest: [0, 1, 2, 3].map((p) => pack.slice(12 + p * 3, 15 + p * 3)),
      called: -1, trump: -1, shown: false, snap: false, kontra: -1, re: false, trick: [], lead: caller, past: [],
      points: [0, 0, 0, 0], melds: [0, 0, 0, 0], tricks: [0, 0, 0, 0], lacks: [[], [], [], []], against: [], winners: null, worth: 0, why: '',
    };
  }
  const copy = (s) => ({
    ...s, hands: s.hands.map((h) => h && h.slice()), rest: s.rest && s.rest.map((h) => h && h.slice()), trick: s.trick.slice(), past: s.past.slice(), points: s.points.slice(),
    melds: s.melds.slice(), tricks: s.tricks.slice(), lacks: s.lacks.map((l) => l.slice()), against: s.against.slice(),
  });
  const turn = (s) => (s.phase === 'done' ? -1 : s.turn);

  /** Who holds or held the called card; only the full game knows. */
  function partnerOf(s) {
    const played = s.past.concat(s.trick).find((t) => t.card === s.called);
    if (played) return played.seat;
    return s.hands.findIndex((h) => h && h.includes(s.called));
  }
  /** How `me` sees `other`: 1 together, -1 against, 0 not known yet. */
  function bond(s, me, other) {
    if (me === other) return 1;
    let partner = -1;
    if (s.shown) partner = partnerOf(s); else if (s.hands[me] && s.hands[me].includes(s.called)) partner = me;
    if (partner >= 0) { const side = (p) => p === s.caller || p === partner; return side(me) === side(other) ? 1 : -1; }
    if (me === s.caller) return s.against.includes(other) ? -1 : 0;
    return other === s.caller ? -1 : 0; // without the called card one plays against the caller
  }

  /* ---------- Moves ---------- */

  const beats = (a, b, trump) => (suit(a) === suit(b) ? a < b : suit(a) === trump);
  const winning = (trick, trump) => trick.reduce((best, t) => (beats(t.card, best.card, trump) ? t : best));
  function allowed(hand, trick, trump) {
    if (!trick.length) return hand;
    const led = suit(trick[0].card);
    const top = winning(trick, trump).card;
    const same = hand.filter((c) => suit(c) === led);
    if (same.length) { if (suit(top) !== led) return same; const over = same.filter((c) => c < top); return over.length ? over : same; }
    const trumps = hand.filter((c) => suit(c) === trump);
    if (!trumps.length) return hand;
    const over = trumps.filter((c) => beats(c, top, trump));
    return over.length ? over : trumps;
  }
  function moves(s) {
    const hand = s.hands[s.turn];
    if (s.phase === 'call') return Array.from({ length: 24 }, (_, c) => c).filter((c) => !hand.includes(c));
    if (s.phase === 'snap') return [PASS, SNAP];
    if (s.phase === 'kontra') return hand.includes(s.called) ? [PASS] : [PASS, KONTRA];
    if (s.phase === 're') return [PASS, REKONTRA];
    return allowed(hand, s.trick, s.trump);
  }
  /** King or over with the other one still in hand. */
  const pairOf = (hand, card) => (rank(card) === 2 && hand.includes(card + 1)) || (rank(card) === 3 && hand.includes(card - 1));

  function go(s, m) {
    if (s.phase === 'call') {
      s.called = m;
      s.trump = suit(m);
      s.hands = s.hands.map((h, p) => h && s.rest[p] ? h.concat(s.rest[p]) : h);
      s.rest = null;
      s.phase = 'snap';
    } else if (s.phase === 'snap') { s.snap = m === SNAP; s.phase = 'kontra'; s.turn = next(s.caller); } else if (s.phase === 'kontra') {
      if (m === KONTRA) { s.kontra = s.turn; s.against.push(s.turn); s.phase = 're'; s.turn = s.caller; } else { s.turn = next(s.turn); if (s.turn === s.caller) s.phase = 'play'; }
    } else if (s.phase === 're') { s.re = m === REKONTRA; s.phase = 'play'; s.turn = s.caller; } else lay(s, m);
    return s;
  }
  function lay(s, card) {
    const { turn: seat, trump } = s;
    const hand = s.hands[seat];
    if (!s.trick.length) { if (pairOf(hand, card)) { s.melds[seat] += suit(card) === trump ? 40 : 20; } } else {
      // What everybody can see from it: suits that somebody has no more.
      const led = suit(s.trick[0].card);
      if (suit(card) !== led) { if (!s.lacks[seat].includes(led)) s.lacks[seat].push(led); if (suit(card) !== trump && !s.lacks[seat].includes(trump)) s.lacks[seat].push(trump); }
    }
    s.hands[seat] = hand.filter((c) => c !== card);
    s.trick.push({ seat, card });
    if (card === s.called) s.shown = true;
    if (s.trick.length === 1 && reached(s)) return;
    if (s.trick.length < 4) { s.turn = next(seat); return; }
    const { seat: winner } = winning(s.trick, trump);
    s.points[winner] += s.trick.reduce((sum, t) => sum + worth(t.card), 0);
    s.tricks[winner]++;
    s.past.push(...s.trick);
    s.trick = [];
    s.lead = s.turn = winner;
    if (reached(s)) return;
    if (!s.hands[winner].length) finish(s, sideOf(s, winner), 'the last trick');
  }
  const sideOf = (s, seat) => { const partner = partnerOf(s); const team = [s.caller, partner]; return [0, 1, 2, 3].filter((p) => team.includes(p) === team.includes(seat)); };
  /** Points of some seats together; twenties only count with a trick. */
  const total = (s, seats) => seats.reduce((n, p) => n + s.points[p], 0) + (seats.some((p) => s.tricks[p]) ? seats.reduce((n, p) => n + s.melds[p], 0) : 0);
  /** Ends the deal when somebody has 66. As long as nobody knows who belongs together, everybody counts alone. */
  function reached(s) {
    if (s.snap) {
      const team = sideOf(s, s.caller);
      const others = [0, 1, 2, 3].filter((p) => !team.includes(p));
      if (others.some((p) => s.tricks[p])) { finish(s, others, 'the snapszer is broken'); return true; }
      if (total(s, team) >= 66) { finish(s, team, 'snapszer'); return true; }
      return false;
    }
    const groups = s.shown ? [sideOf(s, s.caller), [0, 1, 2, 3].filter((p) => !sideOf(s, s.caller).includes(p))] : [[0], [1], [2], [3]];
    const won = groups.find((g) => g.length && total(s, g) >= 66);
    if (won) finish(s, sideOf(s, won[0]), `${total(s, won)} points`);
    return !!won;
  }
  function finish(s, winners, why) {
    const losers = [0, 1, 2, 3].filter((p) => !winners.includes(p));
    s.phase = 'done';
    s.shown = true;
    s.winners = winners;
    s.why = why;
    s.worth = (s.snap ? 6 : !losers.some((p) => s.tricks[p]) ? 3 : total(s, losers) < 33 ? 2 : 1) * (s.kontra >= 0 ? 2 : 1) * (s.re ? 2 : 1);
    if (winners.length === 1) s.worth *= 2; // alone against three
  }
  const gain = (s, seat) => (s.winners.includes(seat) ? s.worth : -s.worth);

  /* ---------- What somebody can know, and simple play ---------- */

  /** The game as one seat sees it: the hands of the others are only a number of cards. */
  function view(s, seat) {
    const v = copy(s);
    v.count = s.hands.map((h) => h.length);
    v.hands = s.hands.map((h, p) => (p === seat ? h.slice() : null));
    v.rest = null;
    if (s.phase !== 'done' && !s.shown) v.partner = -1;
    return v;
  }
  /** Deals the cards that `seat` can't see at random, but so that they fit what happened. */
  function fill(v, seat, random) {
    const s = copy(v);
    const known = new Set(s.hands[seat].concat(s.past.map((t) => t.card), s.trick.map((t) => t.card)));
    const unseen = Array.from({ length: 24 }, (_, c) => c).filter((c) => !known.has(c));
    const others = [0, 1, 2, 3].filter((p) => p !== seat);
    const room = v.count.map((n) => n);
    for (let tries = 0; ; tries++) {
      const hands = [[], [], [], []];
      const cards = unseen.slice();
      for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
      const can = (p, c) => tries > 30 || (!v.lacks[p].includes(suit(c)) && !(c === v.called && v.against.includes(p)));
      cards.sort((a, b) => others.filter((p) => can(p, a)).length - others.filter((p) => can(p, b)).length);
      let fits = true;
      for (const c of cards) {
        const free = others.filter((p) => hands[p].length < room[p] && can(p, c));
        if (!free.length) { if (v.phase === 'call' || others.every((p) => hands[p].length >= room[p])) continue; fits = false; break; }
        // Seats with much room left are more likely.
        const open = free.reduce((n, p) => n + room[p] - hands[p].length, 0);
        let r = random() * open;
        const p = free.find((q) => (r -= room[q] - hands[q].length) < 0) ?? free[0];
        hands[p].push(c);
      }
      if (!fits) continue;
      others.forEach((p) => { s.hands[p] = hands[p]; });
      if (v.phase === 'call') { const left = cards.filter((c) => !hands.some((h) => h.includes(c))); s.rest = [0, 1, 2, 3].map((p) => left.slice(p * 3, p * 3 + 3)); }
      return s;
    }
  }

  /** Cards that make sense to call: the best one missing of each suit in hand. */
  function calls(hand) {
    const out = [];
    for (let q = 0; q < 4; q++) if (hand.some((c) => suit(c) === q)) { const best = [0, 1, 2, 3, 4, 5].map((r) => q * 6 + r).filter((c) => !hand.includes(c)); out.push(best[0], best[1]); }
    return out;
  }
  /** How strong a hand looks: trumps, aces, and best of all the ace of trumps. */
  const power = (s) => { const hand = s.hands[s.turn]; const trumps = hand.filter((c) => suit(c) === s.trump); return trumps.length * 2 + hand.filter((c) => rank(c) === 0).length * 1.5 + (trumps.includes(s.trump * 6) ? 1.5 : 0); };
  const NEED = { snap: 10, kontra: 6.5, re: 9.5 }; // nobody thinks about big words with less
  const ideas = (s) => (s.phase === 'call' ? calls(s.hands[s.turn]) : NEED[s.phase] > power(s) ? [PASS] : moves(s));

  function quick(s, random) {
    const me = s.turn;
    const hand = s.hands[me];
    if (s.phase === 'call') {
      const strength = (q) => hand.filter((c) => suit(c) === q).reduce((n, c) => n + 6 + worth(c), 0) + (hand.includes(q * 6 + 2) && hand.includes(q * 6 + 3) ? 20 : 0);
      const q = [0, 1, 2, 3].sort((a, b) => strength(b) - strength(a))[0];
      return calls(hand).find((c) => suit(c) === q);
    }
    if (s.phase !== 'play') {
      if (s.phase === 'snap') return power(s) > 14 ? SNAP : PASS;
      if (s.phase === 'kontra') return moves(s).length > 1 && power(s) > 8.5 ? KONTRA : PASS;
      return power(s) > 11 ? REKONTRA : PASS;
    }
    const can = allowed(hand, s.trick, s.trump);
    if (can.length === 1) return can[0];
    const by = (f) => can.reduce((a, b) => (f(b) > f(a) ? b : a));
    if (!s.trick.length) {
      const pairs = can.filter((c) => pairOf(hand, c));
      if (pairs.length) return pairs.reduce((a, b) => ((suit(b) === s.trump) * 9 + rank(b) > (suit(a) === s.trump) * 9 + rank(a) ? b : a));
      const gone = new Set(s.past.map((t) => t.card).concat(hand));
      const master = (c) => { for (let x = suit(c) * 6; x < c; x++) if (!gone.has(x)) return false; return true; };
      const trumpsOut = [0, 1, 2, 3, 4, 5].filter((r) => !gone.has(s.trump * 6 + r)).length;
      return by((c) => (master(c) ? (suit(c) === s.trump ? (bond(s, me, s.caller) > 0 ? 9 : 3) : trumpsOut ? 5 : 12) : 0) - worth(c) * 0.3 - (suit(c) === s.trump ? 2 : 0) - (rank(c) === 2 || rank(c) === 3 ? 1 : 0) + random() * 1.5);
    }
    const top = winning(s.trick, s.trump);
    const lies = s.trick.reduce((n, t) => n + worth(t.card), 0);
    const last = s.trick.length === 3;
    return by((c) => {
      const wins = beats(c, top.card, s.trump);
      const friend = bond(s, me, top.seat);
      let v = random() * 0.8 - (suit(c) === s.trump ? 3 : 0);
      if (wins) v += (last ? lies + worth(c) : lies * 0.5 - worth(c) * 0.6) * (friend > 0 ? 0.2 : 1); else v += worth(c) * (friend > 0 ? (last ? 1 : 0.4) : friend < 0 ? -1 : -0.6);
      return v;
    });
  }

  return { PASS, SNAP, KONTRA, REKONTRA, GOAL, WORTH, suit, rank, worth, next, deal, copy, turn, moves, ideas, go, gain, view, fill, quick, bond, partnerOf, sideOf, total, winning, beats, allowed, pairOf };
});
