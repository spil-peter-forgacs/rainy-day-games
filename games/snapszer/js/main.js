/* What Snapszer shows and says. The table itself is shared/cardtable.js, the rules are in logic.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Deck;
  const card = (c) => D.leafName(L.suit(c), L.rank(c));
  const trick = window.createCardTable.trick;
  const isCaller = (s, seat) => seat === s.caller;
  const together = (s, a, b) => { const side = L.sideOf(s, a); return side.includes(b); };
  const list = (names) => (names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

  window.Table = window.createCardTable({
    store: 'snapszer-v1',
    aim: `First to ${L.GOAL} points`,
    over: (scores) => { const top = Math.max(...scores); return top >= L.GOAL ? [0, 1, 2, 3].filter((p) => scores[p] === top) : null; },
    face: (c) => D.leaf(L.suit(c), L.rank(c)),
    name: card,
    sort: (hand, s) => hand.slice().sort((a, b) => (L.suit(b) === s.trump) - (L.suit(a) === s.trump) || a - b),
    lying: (s) => trick(s.trick),
    pause: (before, m, after) => {
      if (before.phase !== 'play') return null;
      const cards = before.trick.concat({ seat: before.turn, card: m });
      if (cards.length < 4) return null;
      return { cards: trick(cards), to: L.winning(cards, before.trump).seat, ms: 1150 };
    },
    quiet: (s, m) => ['snap', 'kontra', 're'].includes(s.phase) && (m === undefined || m === L.PASS),
    ask(s) {
      if (s.phase === 'call') {
        return {
          text: 'You call. Pick a card you don’t have: its suit is trump, and who holds it is your secret partner', grid: 6,
          options: Array.from({ length: 24 }, (_, c) => ({ move: c, label: card(c), off: s.hands[0].includes(c), html: `${D.sign(L.suit(c))}<b style="color:#1d3440">${D.LEAF[L.rank(c)]}</b>` })),
        };
      }
      if (s.phase === 'snap') return { text: 'Announce snapszer? You and your partner then need 66 before the others take a single trick. It counts six points', options: [{ label: 'No, just play', move: L.PASS, cls: 'main' }, { label: 'Snapszer!', move: L.SNAP }] };
      if (s.phase === 'kontra' && L.moves(s).length === 1) return { text: `You hold the ${card(s.called)}. So you are the secret partner!`, options: [{ label: 'Shh!', move: L.PASS, cls: 'main' }] };
      if (s.phase === 'kontra') return { text: 'Do you doubt that the caller will win? Kontra doubles the points', options: [{ label: 'Go on', move: L.PASS, cls: 'main' }, { label: 'Kontra!', move: L.KONTRA }] };
      if (s.phase === 're') return { text: 'Somebody said kontra. Double again?', options: [{ label: 'Go on', move: L.PASS, cls: 'main' }, { label: 'Rekontra!', move: L.REKONTRA }] };
      return null;
    },
    why(s, c) {
      const led = L.suit(s.trick[0].card);
      const hand = s.hands[0];
      if (hand.some((x) => L.suit(x) === led)) return L.suit(c) === led ? 'You must beat it if you can' : `You must follow with ${D.SUITS[led]}`;
      return L.suit(c) === s.trump ? 'You must beat the trump if you can' : `No ${D.SUITS[led]}? Then trump with ${D.SUITS[s.trump]}`;
    },
    tell(s, name) {
      if (s.phase === 'done') return '';
      const you = s.turn === 0;
      if (s.phase === 'call') return you ? 'Look at your first three cards' : `${name(s.turn)} looks at three cards and calls`;
      if (s.phase !== 'play') return you ? 'You may say something' : 'Anything to say?';
      if (!you) return `${name(s.turn)} is thinking…`;
      const pair = !s.trick.length && s.hands[0].find((c) => L.pairOf(s.hands[0], c));
      if (pair !== undefined && pair !== false) return `Your turn. King and over together bring ${s.hands[0].some((c) => L.pairOf(s.hands[0], c) && L.suit(c) === s.trump) ? 40 : 20}`;
      return s.trick.length ? 'Your turn' : 'You lead. Play any card';
    },
    tag(s, seat) {
      if (s.called < 0) return isCaller(s, seat) ? 'calls' : '';
      if (s.shown) return seat ? (together(s, 0, seat) ? ['with', 'with you'] : ['foe', isCaller(s, seat) ? 'caller' : '']) : isCaller(s, 0) ? 'caller' : '';
      const mine = s.hands[0].includes(s.called);
      if (isCaller(s, seat)) return seat === 0 ? 'caller' : mine ? ['with', 'caller, with you'] : ['foe', 'caller'];
      return seat && s.caller === 0 ? (mine ? ['foe', 'against you'] : s.against.includes(seat) ? ['foe', 'against you'] : '?') : '';
    },
    board(s) {
      if (s.called < 0) return '';
      const big = `<span class="big"><b>${D.LEAF[L.rank(s.called)]}</b>${D.sign(L.suit(s.called))}</span>${s.shown ? 'trump' : 'called'}`;
      if (s.phase !== 'play' && s.phase !== 'done') return big;
      const us = L.sideOf(s, 0);
      const them = [0, 1, 2, 3].filter((p) => !us.includes(p));
      const more = (s.snap || s.kontra >= 0 ? `<br>${s.snap ? 'snapszer ' : ''}${s.re ? '×4' : s.kontra >= 0 ? '×2' : ''}` : '');
      return `${big}<br>${s.shown ? `We ${L.total(s, us)}<br>They ${L.total(s, them)}` : `You ${L.total(s, [0])}`}${more}`;
    },
    words(before, m, after, seat, name) {
      if (before.phase === 'call') return `${name(seat)} called the ${card(m)}`;
      if (before.phase === 'play') return `${name(seat)}: ${card(m)}`;
      return m === L.PASS ? '' : `${name(seat)}: ${m === L.SNAP ? 'snapszer' : m === L.KONTRA ? 'kontra' : 'rekontra'}`;
    },
    events(before, m, after, seat, table) {
      const { say, feel, sound } = table;
      if (before.phase === 'call') { sound.merge(4); say(seat, `The ${card(m)}!`); if (after.hands[0].includes(m)) setTimeout(() => sound.plink(880, 0.4), 500); return; }
      if (before.phase !== 'play') {
        if (m === L.PASS) return;
        sound.merge(7);
        if (m === L.SNAP) say(seat, 'Snapszer!'); else if (m === L.KONTRA) say(seat, 'brave'); else say(seat, 'Rekontra!');
        feel(seat, 'happy', 1200);
        return;
      }
      sound.flip();
      const meld = after.melds[seat] - before.melds[seat];
      if (meld) { say(seat, meld === 40 ? 'Forty!' : 'Twenty!'); feel(seat, 'happy', 1300); sound.merge(meld === 40 ? 8 : 5); }
      if (m === before.called && !before.shown) {
        sound.merge(8);
        if (seat === before.caller) say(seat, 'Alone against you all!'); else {
          say(seat, 'partner');
          [1, 2, 3].filter((p) => p !== seat).forEach((p) => feel(p, 'wow', 1500));
          table.tell(seat === 0 ? `Now they know: you play with ${table.name(before.caller)}` : before.caller === 0 ? `${table.name(seat)} is your partner!` : `${table.name(seat)} and ${table.name(before.caller)} belong together`);
        }
        feel(seat, 'happy', 1800);
        return;
      }
      const cards = before.trick.concat({ seat, card: m });
      if (cards.length < 4) return;
      const { seat: winner } = L.winning(cards, before.trump);
      const worth = cards.reduce((n, t) => n + L.worth(t.card), 0);
      if (worth < 13) return;
      feel(winner, 'happy', 1300);
      const poor = cards.filter((t) => t.seat !== winner && L.worth(t.card) >= 10 && L.bond(before, t.seat, winner) < 0)[0];
      if (poor && poor.seat && Math.random() < 0.5) { feel(poor.seat, 'sad', 1500); say(poor.seat, 'lose', 0.6); } else say(winner, 'take', 0.6);
    },
    result(s, name) {
      const gains = [0, 1, 2, 3].map((p) => (s.winners.includes(p) ? s.worth : 0));
      const won = s.winners.includes(0);
      const who = list(s.winners.map((p) => (p ? name(p) : 'You')));
      const losers = [0, 1, 2, 3].filter((p) => !s.winners.includes(p));
      const plain = !losers.some((p) => s.tricks[p]) ? ' The others got no trick.' : !s.snap && L.total(s, losers) < 33 ? ' The others stayed below 33.' : '';
      return { gains, title: `${who} ${s.winners.length > 1 || won ? 'win' : 'wins'}`, text: `${s.why[0].toUpperCase()}${s.why.slice(1)}.${s.snap ? '' : plain}${s.kontra >= 0 ? ` Kontra${s.re ? ' and rekontra' : ''} counted ${s.re ? 'four times' : 'double'}.` : ''}` };
    },
    advice: (s, m) => (s.phase === 'call' ? `I’d call the ${card(m)}` : s.phase === 'play' ? `I’d play the ${card(m)}` : m === L.PASS ? 'I’d go on' : 'I’d dare it'),
  });
})();
