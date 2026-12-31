/* What Hearts shows and says. The table itself is shared/cardtable.js, the rules are in logic.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Deck;
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const ORDER = [0, 1, 2, 3]; // black and red in turns
  const card = (c) => D.frenchName(L.suit(c), RANKS[L.rank(c)]);
  const trick = window.createCardTable.trick;

  window.Table = window.createCardTable({
    store: 'hearts-v1',
    aim: `Until somebody has ${L.GOAL}. The fewest points win`,
    unit: ['point', 'points'],
    done: 'You win with',
    score: (scores) => scores[0],
    rows: 2,
    over: (scores) => (Math.max(...scores) >= L.GOAL ? [0, 1, 2, 3].filter((p) => scores[p] === Math.min(...scores)) : null),
    happy: (s, seat) => s.points[seat] <= 3,
    face: (c) => D.french(L.suit(c), RANKS[L.rank(c)]),
    name: card,
    sort: (hand) => hand.slice().sort((a, b) => ORDER.indexOf(L.suit(a)) - ORDER.indexOf(L.suit(b)) || a - b),
    lifted: (s) => (s.phase === 'pass' ? s.give[0] : []),
    marked: (s) => (s.phase === 'play' && !s.past.length ? s.got[0] : []),
    lying: (s) => trick(s.trick),
    pause(before, m) {
      if (before.phase !== 'play' || before.trick.length < 3) return null;
      const cards = before.trick.concat({ seat: before.turn, card: m });
      return { cards: trick(cards), to: L.winning(cards).seat, ms: 950 };
    },
    quiet: (s) => s.phase === 'pass',
    ask(s) {
      if (s.phase !== 'pass') return null;
      const to = L.WAYS[s.round];
      return { text: `Choose three cards for ${window.Table ? window.Table.name(to) : 'your neighbour'}. High ones, best of all`, options: [{ label: 'Pass them on', move: L.GIVE, cls: 'main', off: s.give[0].length < 3 }], cards: true };
    },
    why(s, c) {
      if (s.phase === 'pass') return 'Three are enough. Tap one to put it back';
      if (!s.trick.length) return s.past.length ? 'Hearts may only lead when one has been thrown away' : 'The two of clubs begins';
      return L.suit(c) !== L.suit(s.trick[0].card) && s.hands[0].some((x) => L.suit(x) === L.suit(s.trick[0].card)) ? `You must follow with ${D.FRENCH[L.suit(s.trick[0].card)]}` : 'No bad points in the first trick';
    },
    tell(s, name) {
      if (s.phase === 'done') return '';
      if (s.phase === 'pass') return s.turn ? 'Everybody chooses three cards' : `${s.give[0].length} of 3 chosen`;
      if (s.turn) return `${name(s.turn)} is thinking…`;
      return s.trick.length ? 'Your turn' : 'You lead';
    },
    tag: (s, seat) => (s.phase !== 'done' && s.points[seat] ? ['foe', `+${s.points[seat]}`] : ''),
    board: (s) => `<span class="big">${D.frenchSign(1)}<b>1</b></span><span class="big"><b>Q</b><span class="spade">${D.frenchSign(0)}</span><b>13</b></span>${s.open ? 'hearts are out' : ''}`,
    words: (before, m, after, seat, name) => (before.phase === 'play' ? `${name(seat)}: ${card(m)}` : ''),
    events(before, m, after, seat, { say, feel, sound, tell, name }) {
      if (before.phase === 'pass') {
        if (m === L.GIVE) { sound.whoosh(); say(L.WAYS[before.round], ['Oh, thank you. Really', 'For me? How kind', 'Hmm, those?'][Math.floor(Math.random() * 3)], 0.8); tell('The framed cards are new'); } else sound.pick();
        return;
      }
      sound.flip();
      if (L.suit(m) === L.HEARTS && !before.open) sound.plink(520, 0.3);
      if (m === L.QUEEN && before.trick.length && L.suit(before.trick[0].card) !== L.SPADES) { say(seat, 'A lady for you!'); feel(seat, 'happy', 1500); }
      if (before.trick.length < 3) return;
      const cards = before.trick.concat({ seat, card: m });
      const got = L.winning(cards).seat;
      const bad = cards.reduce((n, t) => n + L.worth(t.card), 0);
      if (bad >= 13) { sound.nope(); feel(got, 'angry', 1900); say(got, 'lose'); [1, 2, 3].filter((p) => p !== got).forEach((p) => feel(p, 'happy', 1300)); if (!got) tell('Ouch, the queen of spades'); } else if (bad > 1) { feel(got, 'sad', 1400); say(got, 'lose', 0.5); }
      if (after.points[got] === 25 || (after.points[got] >= 20 && after.points.filter((x) => x).length === 1)) tell(`Careful, ${got ? `${name(got)} may get` : 'you may get'} all of them!`);
    },
    result(s, name) {
      const [w] = s.winners;
      if (s.moon >= 0) return { gains: s.points, title: `${s.moon ? `${name(s.moon)} shot` : 'You shot'} the moon!`, text: 'All 26 bad points in one hand. So the three others get 26 each.' };
      return { gains: s.points, title: s.points[0] ? (s.points[0] < 4 ? 'Not bad at all' : s.points[0] > 12 ? 'That hurt' : 'So that’s that') : 'You got away clean', text: `${s.winners.includes(0) ? 'Nobody has fewer than you' : `${name(w)} got the fewest`} in this deal.` };
    },
    advice: (s, m) => (m === L.GIVE ? 'I’d pass these on' : s.phase === 'pass' ? `I’d give away the ${card(m)}` : `I’d play the ${card(m)}`),
  });
  window.Table.refresh();
})();
