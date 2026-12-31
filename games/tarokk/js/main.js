/* What Tarokk shows and says. The table itself is shared/cardtable.js, the rules are in logic.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Deck;
  const PRICE = ['Solo', 'One', 'Two', 'Three'];
  const short = (c) => (L.isTarokk(c) ? D.ROMAN[c] : ['K', 'Q', 'R', 'J', L.suit(c) % 2 ? 'A' : '10'][L.rank(c)]);
  const card = (c) => (L.isTarokk(c) ? D.tarokkName(c + 1) : D.frenchName(L.suit(c), short(c)));
  const trick = window.createCardTable.trick;
  const list = (names) => (names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
  const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
  const bidding = (s) => s.phase === 'bid';

  window.Table = window.createCardTable({
    store: 'tarokk-v1',
    aim: `An evening has ${L.DEALS} deals`,
    unit: ['point', 'points'],
    done: 'You win with',
    higher: true,
    score: (scores) => scores[0],
    rows: 2,
    over: (scores, deals) => (deals >= L.DEALS ? [0, 1, 2, 3].filter((p) => scores[p] === Math.max(...scores)) : null),
    face: (c) => (L.isTarokk(c) ? D.tarokk(c + 1) : D.french(L.suit(c), short(c))),
    name: card,
    sort: (hand) => hand.slice().sort((a, b) => L.isTarokk(b) - L.isTarokk(a) || (L.isTarokk(a) ? b - a : a - b)),
    lifted: (s) => (s.phase === 'away' && s.turn === 0 ? s.away[0] : []),
    lying: (s) => (s.talon.length ? s.talon.map((_, i) => ({ card: `t${i}`, x: (i - 2.5) * 0.36, y: 0, flat: [(i - 2.5) * 0.4, 0], w: 0.8, back: true, label: 'Talon' })) : trick(s.trick)),
    pause(before, m) {
      if (before.phase !== 'play' || before.trick.length < 3) return null;
      const cards = before.trick.concat({ seat: before.turn, card: m });
      return { cards: trick(cards), to: L.winning(cards).seat, ms: 1150 };
    },
    aside: (s) => bidding(s),
    quiet: (s, m) => s.phase === 'away' || (s.phase === 'kontra' && (m === undefined || m === L.PASS)),
    ask(s) {
      if (bidding(s)) {
        const can = L.moves(s);
        const may = can.length > 1;
        return {
          text: may ? 'How many cards of the talon do you need? The fewer you take, the more the game counts' : s.hands[0].some((c) => L.HONOURS.includes(c)) ? 'Nobody can bid higher than that' : 'Without the skíz, the XXI or the I you can’t bid',
          options: [{ label: 'Pass', move: L.PASS, cls: may ? '' : 'main' }].concat([3, 2, 1, 0].map((n) => ({ label: PRICE[n], move: L.BID + n })).filter((x) => can.includes(x.move))),
        };
      }
      if (s.phase === 'away') return s.room[0] ? { text: `You got ${s.room[0]} from the talon. Put ${s.room[0] === 1 ? 'one card' : `${s.room[0]} cards`} away`, options: [{ label: 'Put away', move: L.READY, cls: 'main', off: s.away[0].length < s.room[0] }], cards: true } : { text: 'Solo: nothing from the talon', options: [{ label: 'Go on', move: L.READY, cls: 'main' }] };
      if (s.phase === 'call') return { text: 'Who holds the tarokk you call is your secret partner', options: L.moves(s).map((c) => ({ move: c, label: s.hands[0].includes(c) ? `${D.ROMAN[c]}, alone` : D.ROMAN[c], cls: s.hands[0].includes(c) ? '' : 'main' })) };
      if (s.phase === 'kontra' && L.moves(s).length === 1) return { text: `You hold the ${D.ROMAN[s.called]}. So you are the secret partner!`, options: [{ label: 'Shh!', move: L.PASS, cls: 'main' }] };
      if (s.phase === 'kontra') return { text: 'Do you doubt that the caller will win? Kontra doubles the game', options: [{ label: 'Go on', move: L.PASS, cls: 'main' }, { label: 'Kontra!', move: L.KONTRA }] };
      return null;
    },
    why(s, c) {
      if (s.phase === 'away') return s.away[0].length >= s.room[0] ? 'That’s enough. Tap one to take it back' : L.KINGS.includes(c) || L.HONOURS.includes(c) ? 'Kings, skíz, XXI and I must stay' : 'Tarokks only when nothing else is left';
      const led = L.suit(s.trick[0].card);
      return s.hands[0].some((x) => L.suit(x) === led) ? `You must follow with ${led === 4 ? 'a tarokk' : D.FRENCH[led]}` : `No ${D.FRENCH[led]}? Then play a tarokk`;
    },
    tell(s, name) {
      if (s.phase === 'done') return '';
      const you = s.turn === 0;
      if (bidding(s)) return you ? 'Will you bid?' : `${name(s.turn)} looks at the cards`;
      if (s.phase === 'away') return you ? `${s.away[0].length} of ${s.room[0]} chosen` : 'Everybody puts cards away';
      if (s.phase === 'call') return you ? 'Call your partner' : `${name(s.turn)} calls a partner`;
      if (s.phase === 'kontra') return 'Anything to say?';
      return you ? (s.trick.length ? 'Your turn' : 'You lead') : `${name(s.turn)} is thinking…`;
    },
    tag(s, seat) {
      if (s.phase === 'bid') return s.caller === seat ? PRICE[s.take] : s.out[seat] ? 'pass' : '';
      if (s.called < 0) return s.caller === seat ? 'caller' : '';
      if (s.shown) return seat ? (L.sideOf(s, 0).includes(seat) ? ['with', 'with you'] : ['foe', s.caller === seat ? 'caller' : '']) : s.caller === 0 ? 'caller' : '';
      const mine = s.hands[0].includes(s.called);
      if (s.caller === seat) return seat === 0 ? 'caller' : mine ? ['with', 'caller, with you'] : ['foe', 'caller'];
      return seat && s.caller === 0 ? (mine || s.against.includes(seat) ? ['foe', 'against you'] : '?') : '';
    },
    board(s) {
      if (bidding(s)) return s.caller < 0 ? '' : `<b>${PRICE[s.take]}</b>`;
      if (s.called < 0) return `<b>${PRICE[s.take]}</b>`;
      const us = s.shown ? L.sideOf(s, 0) : [0];
      const points = (side) => side.reduce((n, p) => n + s.won[p].reduce((k, c) => k + L.worth(c), 0), 0);
      const them = [0, 1, 2, 3].filter((p) => !us.includes(p));
      return `<b>${D.ROMAN[s.called]}</b><br>${s.shown ? 'is out' : 'called'}<br>${PRICE[s.take]}${s.kontra >= 0 ? ' ×2' : ''}${s.past.length ? `<br>${s.shown ? `We ${points(us)}<br>They ${points(them)}` : `You ${points(us)}`}` : ''}`;
    },
    words(before, m, after, seat, name) {
      if (before.phase === 'bid') return `${name(seat)}: ${m === L.PASS ? 'pass' : PRICE[m - L.BID]}`;
      if (before.phase === 'call') return `${name(seat)} called the ${card(m)}`;
      return before.phase === 'play' ? `${name(seat)}: ${card(m)}` : m === L.KONTRA ? `${name(seat)}: kontra` : '';
    },
    events(before, m, after, seat, { say, feel, sound, tell, name }) {
      if (before.phase === 'bid') {
        say(seat, m === L.PASS ? 'Pass' : `${PRICE[m - L.BID]}!`);
        if (m === L.PASS) sound.tick(); else sound.merge(4);
        if (after.phase === 'away' && before.out.every((x, p) => x || p === seat) && m === L.PASS && before.caller < 0) say(after.caller, 'Nobody? Then I must');
        return;
      }
      if (before.phase === 'away') { sound.pick(); return; }
      if (before.phase === 'call') { sound.merge(5); say(seat, `The ${D.ROMAN[m]}!`); if (after.hands[0].includes(m) && seat) setTimeout(() => sound.plink(880, 0.4), 500); return; }
      if (before.phase === 'kontra') { if (m === L.KONTRA) { sound.merge(7); say(seat, 'brave'); feel(seat, 'happy', 1200); } return; }
      sound.flip();
      if (m === before.called && !before.shown) {
        sound.merge(8);
        if (seat === before.caller) say(seat, 'Alone against you all!'); else {
          say(seat, 'partner');
          [1, 2, 3].filter((p) => p !== seat).forEach((p) => feel(p, 'wow', 1500));
          tell(seat === 0 ? `Now they know: you play with ${name(before.caller)}` : before.caller === 0 ? `${name(seat)} is your partner!` : `${name(seat)} and ${name(before.caller)} belong together`);
        }
        feel(seat, 'happy', 1800);
        return;
      }
      if (before.trick.length < 3) return;
      const cards = before.trick.concat({ seat, card: m });
      const { seat: won, card: best } = L.winning(cards);
      if (best === L.SKIZ && cards.some((t) => t.card === L.XXI)) { const poor = cards.find((t) => t.card === L.XXI).seat; if (L.bond(after, won, poor) < 1) { sound.merge(10); say(won, 'I caught the XXI!'); feel(won, 'happy', 2200); feel(poor, 'angry', 2200); return; } }
      const worth = cards.reduce((n, t) => n + L.worth(t.card), 0);
      if (worth < 9) return;
      feel(won, 'happy', 1300);
      const poor = cards.find((t) => L.worth(t.card) === 5 && L.bond(before, t.seat, won) < 0);
      if (poor && Math.random() < 0.6) { feel(poor.seat, 'sad', 1500); say(poor.seat, 'lose', 0.6); } else say(won, 'take', 0.6);
    },
    result(s, name) {
      const who = s.winners.length ? list(s.winners.map((p) => (p ? name(p) : 'You'))) : 'Nobody';
      const team = L.sideOf(s, s.caller);
      const side = team.includes(0) ? 1 : -1;
      const own = `${team.includes(0) ? 'Your side' : 'The caller’s side'}: `;
      return {
        gains: s.pay, title: s.winners.length ? `${who} ${s.winners.length > 1 || s.winners[0] === 0 ? 'win' : 'wins'}` : 'All even',
        text: `${own}${s.list.map(([text, n]) => `${text} ${signed(team.includes(0) ? n * side : n)}`).join(', ')}.${s.kontra >= 0 ? ' With kontra.' : ''}`,
      };
    },
    advice: (s, m) => (bidding(s) ? (m === L.PASS ? 'I’d pass' : `I’d bid ${PRICE[m - L.BID].toLowerCase()}`) : s.phase === 'away' ? (m === L.READY ? 'I’d put these away' : `I’d put away the ${card(m)}`) : s.phase === 'call' ? `I’d call the ${D.ROMAN[m]}` : m === L.PASS ? 'I’d go on' : m === L.KONTRA ? 'I’d dare it' : `I’d play the ${card(m)}`),
  });
})();
