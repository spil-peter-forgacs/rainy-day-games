/*
 * Rules of Tarokk with a called partner (the Hungarian game "calling the twenty"), without any drawing.
 * Cards 0 to 21 are the tarokks I to XXI and the skíz, the trumps. From 22 on come four suits of five:
 * 22 + suit * 5 + rank, with king, queen, rider, jack and a plain card (ten in black, ace in red).
 *
 * Who has the skíz, the XXI or the I may bid to take three, two, one or no cards from the talon. The one who bids most
 * plays against the others with a secret partner: he calls the highest tarokk below the XXI that he has not got.
 * The caller's side needs 48 of the 94 points. Left out of the full game: holding a bid, cue bids and announcements.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PASS = -1;
  const READY = -2; // the cards to put away are chosen
  const KONTRA = -3;
  const BID = 100; // + how many cards are taken: 3, 2, 1, 0
  const DEALS = 4; // of an evening
  const [PAGAT, XX, XXI, SKIZ] = [0, 19, 20, 21];
  const HONOURS = [PAGAT, XXI, SKIZ];
  const KINGS = [22, 27, 32, 37];
  const SHARES = { 3: [3, 1, 1, 1], 2: [2, 2, 1, 1], 1: [1, 2, 2, 1], 0: [0, 2, 2, 2] };
  const suit = (c) => (c < 22 ? 4 : Math.floor((c - 22) / 5));
  const rank = (c) => (c < 22 ? c : (c - 22) % 5);
  const isTarokk = (c) => c < 22;
  const worth = (c) => (c < 22 ? (HONOURS.includes(c) ? 5 : 1) : [5, 4, 3, 2, 1][(c - 22) % 5]);
  const next = (seat) => (seat + 1) % 4;
  const value = (take) => 4 - take; // three 1, two 2, one 3, solo 4

  function deal(dealer, random = Math.random) {
    const pack = Array.from({ length: 42 }, (_, i) => i);
    let hands;
    do { // somebody must be able to bid
      for (let i = 41; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pack[i], pack[j]] = [pack[j], pack[i]]; }
      hands = [0, 1, 2, 3].map((p) => pack.slice(p * 9, p * 9 + 9));
    } while (!hands.some((h) => h.some((c) => HONOURS.includes(c)) && h.filter(isTarokk).length > 4));
    const lead = next(dealer);
    return {
      phase: 'bid', dealer, lead, turn: lead, hands, talon: pack.slice(36), out: [false, false, false, false], take: 4, caller: -1, away: [[], [], [], []], room: [0, 0, 0, 0],
      called: -1, shown: false, alone: false, kontra: -1, against: [], trick: [], past: [], won: [[], [], [], []], tricks: [0, 0, 0, 0], lacks: [[], [], [], []], lastTrick: null, caught: -1, winners: null, pay: null, list: null, points: 0,
    };
  }
  const copy = (s) => ({
    ...s, hands: s.hands.map((h) => h && h.slice()), talon: s.talon.slice(), out: s.out.slice(), away: s.away.map((a) => a && a.slice()), room: s.room.slice(), against: s.against.slice(), trick: s.trick.slice(),
    past: s.past.slice(), won: s.won.map((w) => w.slice()), tricks: s.tricks.slice(), lacks: s.lacks.map((l) => l.slice()),
  });
  const turn = (s) => (s.phase === 'done' ? -1 : s.turn);

  /* ---------- Who belongs to whom ---------- */

  function partnerOf(s) {
    const played = s.past.concat(s.trick).find((t) => t.card === s.called);
    if (played) return played.seat;
    return s.hands.findIndex((h) => h && h.includes(s.called));
  }
  const sideOf = (s, seat) => { const team = [s.caller, partnerOf(s)]; return [0, 1, 2, 3].filter((p) => team.includes(p) === team.includes(seat)); };
  /** How `me` sees `other`: 1 together, -1 against, 0 not known yet. */
  function bond(s, me, other) {
    if (me === other) return 1;
    let partner = -1;
    if (s.shown) partner = partnerOf(s); else if (s.hands[me] && s.hands[me].includes(s.called)) partner = me;
    if (partner >= 0) { const side = (p) => p === s.caller || p === partner; return side(me) === side(other) ? 1 : -1; }
    if (me === s.caller) return s.against.includes(other) ? -1 : 0;
    return other === s.caller ? -1 : 0;
  }

  /* ---------- Moves ---------- */

  /** What may be put away: no kings, no honours, and tarokks only when nothing else is left. */
  function loose(hand, given) {
    const free = hand.filter((c) => !given.includes(c) && !KINGS.includes(c) && !HONOURS.includes(c));
    const plain = free.filter((c) => !isTarokk(c));
    return plain.length ? plain : free;
  }
  /** Tarokks that may be called: the highest below the XXI that is missing; with the XX in hand also the XX itself. */
  function calls(hand) {
    const best = [];
    for (let c = XX; c > PAGAT; c--) if (!hand.includes(c)) { best.push(c); break; }
    return hand.includes(XX) ? best.concat(XX) : best;
  }
  const winning = (trick) => trick.reduce((b, t) => (beats(t.card, b.card) ? t : b));
  const beats = (a, b) => (suit(a) === suit(b) ? (isTarokk(a) ? a > b : a < b) : isTarokk(a));
  function allowed(hand, trick) {
    if (!trick.length) return hand;
    const led = suit(trick[0].card);
    const same = hand.filter((c) => suit(c) === led);
    if (same.length) return same;
    const tarokks = hand.filter(isTarokk);
    return tarokks.length ? tarokks : hand;
  }
  function moves(s) {
    const hand = s.hands[s.turn];
    if (s.phase === 'bid') {
      const may = hand.some((c) => HONOURS.includes(c));
      return [PASS].concat(may ? [3, 2, 1, 0].filter((n) => n < s.take).map((n) => BID + n) : []);
    }
    if (s.phase === 'away') { const given = s.away[s.turn]; return given.length < s.room[s.turn] ? loose(hand, given).concat(given) : given.concat(READY); }
    if (s.phase === 'call') return calls(hand);
    if (s.phase === 'kontra') return hand.includes(s.called) ? [PASS] : [PASS, KONTRA];
    return allowed(hand, s.trick);
  }
  function ideas(s) {
    if (s.phase === 'bid') return moves(s).slice(0, 3);
    if (s.phase === 'kontra') return power(s.hands[s.turn]) > 9 ? moves(s) : [PASS];
    if (s.phase !== 'away') return moves(s);
    const given = s.away[s.turn];
    return given.length < s.room[s.turn] ? [throwAway(s.hands[s.turn], given)] : [READY];
  }
  /** Short suits are emptied first, so that one can trump there. */
  function throwAway(hand, given) {
    const left = hand.filter((c) => !given.includes(c));
    const many = (c) => left.filter((x) => suit(x) === suit(c)).length + (left.includes(22 + suit(c) * 5) ? 1.5 : 0);
    return loose(hand, given).reduce((a, b) => (isTarokk(b) ? (b < a ? b : a) : many(b) * 10 - worth(b) < many(a) * 10 - worth(a) ? b : a));
  }

  function go(s, m) {
    const seat = s.turn;
    if (s.phase === 'bid') {
      if (m === PASS) s.out[seat] = true; else { s.take = m - BID; s.caller = seat; }
      const others = [1, 2, 3].map((k) => (seat + k) % 4).filter((p) => !s.out[p]);
      if (s.caller >= 0 && (s.take === 0 || others.every((p) => p === s.caller) && (others.length || !s.out[seat]))) share(s);
      else if (!others.length && s.out[seat]) { s.caller = force(s); s.take = 3; share(s); } else s.turn = others[0] === undefined ? seat : others[0];
    } else if (s.phase === 'away') {
      if (m !== READY) { const a = s.away[seat]; s.away[seat] = a.includes(m) ? a.filter((c) => c !== m) : a.concat(m); return s; }
      s.hands[seat] = s.hands[seat].filter((c) => !s.away[seat].includes(c));
      s.turn = next(seat);
      if (s.turn === s.caller) s.phase = 'call';
    } else if (s.phase === 'call') {
      s.called = m;
      s.alone = s.hands[seat].includes(m);
      s.phase = 'kontra';
      s.turn = next(seat);
    } else if (s.phase === 'kontra') {
      if (m === KONTRA) { s.kontra = seat; s.against.push(seat); }
      s.turn = next(seat);
      if (m === KONTRA || s.turn === s.caller) { s.phase = 'play'; s.turn = s.lead; }
    } else lay(s, m);
    return s;
  }
  /** When everybody passes, the one with the most tarokks has to play for the smallest price. */
  const force = (s) => [0, 1, 2, 3].map((k) => (s.lead + k) % 4).filter((p) => !s.hands[p] || s.hands[p].some((c) => HONOURS.includes(c))).sort((a, b) => count(s, b) - count(s, a))[0];
  const count = (s, p) => (s.hands[p] ? s.hands[p].filter(isTarokk).length : 0);
  function share(s) {
    const talon = s.talon.slice();
    for (let k = 0; k < 4; k++) {
      const p = (s.caller + k) % 4;
      const n = SHARES[s.take][k];
      s.room[p] = n;
      const cards = talon.splice(0, n);
      if (s.hands[p]) s.hands[p] = s.hands[p].concat(cards.filter((c) => c >= 0));
    }
    s.taken = SHARES[s.take][(4 - s.caller) % 4];
    s.talon = [];
    s.phase = 'away';
    s.turn = s.caller;
  }
  function lay(s, card) {
    const seat = s.turn;
    if (s.trick.length) {
      const led = suit(s.trick[0].card);
      if (suit(card) !== led) { if (!s.lacks[seat].includes(led)) s.lacks[seat].push(led); if (!isTarokk(card) && !s.lacks[seat].includes(4)) s.lacks[seat].push(4); }
    }
    s.hands[seat] = s.hands[seat].filter((c) => c !== card);
    s.trick.push({ seat, card });
    if (card === s.called) s.shown = true;
    if (s.trick.length < 4) { s.turn = next(seat); return; }
    const best = winning(s.trick);
    s.won[best.seat].push(...s.trick.map((t) => t.card));
    s.tricks[best.seat]++;
    const lost = s.trick.find((t) => t.card === XXI);
    if (lost && best.card === SKIZ) s.caught = lost.seat;
    s.past.push(...s.trick);
    s.lastTrick = s.trick;
    s.trick = [];
    s.turn = s.lead = best.seat;
    if (!s.hands[best.seat].length) finish(s);
  }
  function finish(s) {
    s.phase = 'done';
    s.shown = true;
    const team = sideOf(s, s.caller);
    const others = [0, 1, 2, 3].filter((p) => !team.includes(p));
    const cards = (side) => side.flatMap((p) => s.won[p]);
    const mine = cards(team).concat(s.away[s.caller]);
    const theirs = cards(others);
    s.points = mine.reduce((n, c) => n + worth(c), 0);
    const list = []; // what each player of the other side pays; below zero it is the other way round
    const base = value(s.take) * (s.kontra >= 0 ? 2 : 1);
    const won = s.points >= 48;
    const all = (side) => side.reduce((n, p) => n + s.tricks[p], 0) === 9;
    const times = all(team) || all(others) ? 3 : s.points >= 71 || s.points <= 23 ? 2 : 1;
    list.push([times === 3 ? 'every trick' : times === 2 ? 'a double game' : `${s.points} points of 94`, (won ? 1 : -1) * base * times]);
    const has = (set, name, price) => { if (set.every((c) => mine.includes(c))) list.push([name, price]); else if (set.every((c) => theirs.includes(c))) list.push([name, -price]); };
    has(HONOURS, 'all three honours', 1);
    has(KINGS, 'four kings', 1);
    const last = s.lastTrick.find((t) => t.card === PAGAT);
    if (last) { const side = team.includes(last.seat) ? 1 : -1; list.push([winning(s.lastTrick).card === PAGAT ? 'the pagát wins the last trick' : 'the pagát lost at the end', winning(s.lastTrick).card === PAGAT ? 5 * side : -5 * side]); }
    if (s.caught >= 0) { const side = team.includes(s.caught) ? -1 : 1; const skiz = s.past.find((t) => t.card === SKIZ).seat; if (team.includes(skiz) !== team.includes(s.caught)) list.push(['the skíz caught the XXI', 21 * side]); }
    s.list = list;
    const sum = list.reduce((n, x) => n + x[1], 0);
    s.pay = [0, 1, 2, 3].map((p) => (team.includes(p) ? sum * (team.length === 1 ? 3 : 1) : -sum));
    s.winners = sum > 0 ? team : sum < 0 ? others : [];
  }
  const gain = (s, seat) => s.pay[seat] + (sideOf(s, s.caller).includes(seat) ? 1 : -1) * (s.points - 47.5) / 30;

  /* ---------- What somebody can know, and simple play ---------- */

  function view(s, seat) {
    const v = copy(s);
    v.count = s.hands.map((h) => h.length);
    v.hands = s.hands.map((h, p) => (p === seat ? h.slice() : null));
    v.gone = s.away.map((a) => a.length);
    v.away = s.away.map((a, p) => (p === seat ? a.slice() : null));
    v.talon = s.talon.map(() => -1);
    return v;
  }
  function fill(v, seat, random) {
    const s = copy(v);
    const choosing = v.phase === 'away';
    const mine = v.hands[seat].concat(v.away[seat].filter((c) => !v.hands[seat].includes(c)));
    const known = new Set(mine.concat(v.past.map((t) => t.card), v.trick.map((t) => t.card)));
    const cards = Array.from({ length: 42 }, (_, c) => c).filter((c) => !known.has(c));
    const others = [0, 1, 2, 3].filter((p) => p !== seat);
    for (let tries = 0; ; tries++) {
      for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
      const hands = [[], [], [], []];
      const away = [[], [], [], []];
      const pool = cards.slice();
      // Cards put away earlier were plain ones; while cards are being put away they are still in the hand.
      for (const p of others) {
        const n = choosing && v.count[p] > 9 ? 0 : v.gone[p];
        for (let i = 0; i < n; i++) { const k = pool.findIndex((c) => !isTarokk(c) && !KINGS.includes(c)); away[p].push(pool.splice(k < 0 ? 0 : k, 1)[0]); }
      }
      const can = (p, c) => tries > 25 || (!v.lacks[p].includes(suit(c)) && !(c === v.called && v.against.includes(p)));
      pool.sort((a, b) => others.filter((p) => can(p, a)).length - others.filter((p) => can(p, b)).length);
      let good = true;
      const rest = [];
      for (const c of pool) {
        const free = others.filter((p) => hands[p].length < v.count[p] && can(p, c));
        if (!free.length) { if (rest.length < v.talon.length) { rest.push(c); continue; } good = false; break; }
        let r = random() * (free.reduce((n, p) => n + v.count[p] - hands[p].length, 0) + v.talon.length - rest.length);
        const p = free.find((q) => (r -= v.count[q] - hands[q].length) < 0);
        if (p === undefined) rest.push(c); else hands[p].push(c);
      }
      if (!good) continue;
      others.forEach((p) => { s.hands[p] = hands[p]; s.away[p] = away[p]; });
      // Bidders have an honour.
      if (tries < 12 && v.caller >= 0 && v.caller !== seat && !v.past.length && !hands[v.caller].some((c) => HONOURS.includes(c))) continue;
      s.talon = rest;
      if (choosing) for (const p of others) if (v.count[p] > 9) s.away[p] = [];
      return s;
    }
  }

  const power = (hand) => { const t = hand.filter(isTarokk); return t.length + t.filter((c) => c > 15).length * 0.8 + hand.filter((c) => KINGS.includes(c)).length * 0.6 + (hand.includes(SKIZ) ? 1 : 0); };
  function quick(s, random) {
    const me = s.turn;
    const hand = s.hands[me];
    const tarokks = hand.filter(isTarokk);
    if (s.phase === 'bid') {
      const can = moves(s);
      if (can.length === 1) return PASS;
      const lowest = can[1] - BID;
      return power(hand) > [15, 12.5, 10.5, 7.5][lowest] ? BID + lowest : PASS;
    }
    if (s.phase === 'away') return ideas(s)[0];
    if (s.phase === 'call') return calls(hand)[0];
    if (s.phase === 'kontra') return power(hand) > 12.5 && moves(s).length > 1 ? KONTRA : PASS;
    const can = allowed(hand, s.trick);
    if (can.length === 1) return can[0];
    const by = (f) => can.reduce((a, b) => (f(b) > f(a) ? b : a));
    const caller = bond(s, me, s.caller) > 0;
    if (!s.trick.length) {
      return by((c) => {
        if (isTarokk(c)) return c === PAGAT ? -20 : c === XXI && !s.past.some((t) => t.card === SKIZ) && !hand.includes(SKIZ) ? -15 : (caller ? 4 + c * 0.1 : -1 - c * 0.1) + random() * 2;
        const played = s.past.some((t) => suit(t.card) === suit(c));
        return (KINGS.includes(c) ? (played ? -3 : 5) : caller ? -worth(c) : 2 - worth(c) * 0.5) + random() * 2;
      });
    }
    const top = winning(s.trick);
    const lies = s.trick.reduce((n, t) => n + worth(t.card), 0);
    const last = s.trick.length === 3;
    const friend = bond(s, me, top.seat);
    const skizOut = s.past.some((t) => t.card === SKIZ) || hand.includes(SKIZ) || s.trick.some((t) => t.card === SKIZ);
    return by((c) => {
      const wins = beats(c, top.card);
      let v = random() * 0.6 - (isTarokk(c) ? c * 0.12 : 0);
      if (c === XXI && !last && !skizOut) v -= 14;
      if (c === PAGAT) v += last && wins ? 6 : friend > 0 && last ? 4 : -8;
      if (c === SKIZ && s.trick.some((t) => t.card === XXI)) v += friend > 0 ? -30 : 40;
      if (wins) v += (lies + worth(c) * (last ? 1 : 0.2)) * (friend > 0 ? 0.15 : 1); else v += worth(c) * (friend > 0 ? (last ? 1 : 0.4) : -1);
      return v;
    });
  }

  return { PASS, READY, KONTRA, BID, DEALS, PAGAT, XX, XXI, SKIZ, HONOURS, KINGS, suit, rank, isTarokk, worth, next, value, deal, copy, turn, moves, ideas, go, gain, view, fill, quick, bond, partnerOf, sideOf, winning, beats, allowed, calls, loose };
});
