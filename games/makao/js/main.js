/* What Makaó shows and says. The table itself is shared/cardtable.js, the rules are in logic.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Deck;
  const card = (c) => D.leafName(L.suit(c), L.rank(c));
  const TILT = [4, -7, 9, -3, 6];
  const can = (s) => s.phase === 'play' && s.turn === 0;
  const stuck = (s) => can(s) && L.moves(s).length === 1;

  window.Table = window.createCardTable({
    store: 'makao-v1',
    aim: `First to ${L.GOAL} points`,
    over: (scores) => { const top = Math.max(...scores); return top >= L.GOAL ? [scores.indexOf(top)] : null; },
    face: (c) => D.leaf(L.suit(c), L.rank(c)),
    name: card,
    sort: (hand) => hand.slice().sort((a, b) => a - b),
    lying: (s) => [{ card: 'stock', x: -0.62, y: 0, flat: [-0.62, 0], w: 1.05, back: true, tap: can(s), mark: stuck(s), text: s.take ? `+${s.take}` : '', label: 'Stock. Draw a card' }]
      .concat(s.pile.slice(-4).map((c, i, all) => ({ card: c, x: 0.62 + (all.length - 1 - i) * 0.05, y: 0, flat: [0.62 + (all.length - 1 - i) * 0.05, 0], w: 1.05, r: i === all.length - 1 ? 0 : TILT[(s.pile.length - all.length + i) % 5] }))),
    moveOf: (s, id) => (id === 'stock' ? L.DRAW : id),
    ask(s) {
      if (s.phase === 'suit') return { text: 'Which suit do you want?', grid: 4, options: [0, 1, 2, 3].map((q) => ({ move: L.SUIT + q, label: D.SUITS[q], html: D.sign(q) })) };
      if (s.take) return { text: `A seven! Take ${s.take} cards${L.moves(s).length > 1 ? ' or answer with a seven' : ''}`, options: [{ label: `Take ${s.take}`, move: L.DRAW, cls: 'main' }], cards: true, low: true };
      if (s.skip) return { text: `An ace! Sit out${L.moves(s).length > 1 ? ' or answer with an ace' : ' this time'}`, options: [{ label: 'Sit out', move: L.DRAW, cls: 'main' }], cards: true, low: true };
      return null;
    },
    why: (s) => (s.take ? 'Only a seven helps now' : s.skip ? 'Only an ace helps now' : `It must be one of the ${D.SUITS[s.suit]}, the same rank, or an over`),
    tell(s, name) {
      if (s.phase === 'done') return '';
      if (s.turn) return `${name(s.turn)} is thinking…`;
      if (s.phase === 'suit') return 'Your over names the suit';
      if (stuck(s) && !s.take && !s.skip) return 'Nothing fits. Tap the stock to draw';
      return s.hands[0].length === 1 ? 'Makaó! One card left' : 'Lay a card that fits, or draw one';
    },
    tag: (s, seat) => { const n = s.hands[seat].length; return seat && s.phase !== 'done' ? (n === 1 ? ['foe', 'makaó!'] : `${n} cards`) : ''; },
    board: (s) => (s.phase === 'suit' ? '' : `<span class="big">${D.sign(s.suit)}</span>or ${{ A: 'aces', K: 'kings', O: 'overs', U: 'unders' }[D.LEAF[L.rank(L.top(s))]] || `${D.LEAF[L.rank(L.top(s))]}s`}`),
    words(before, m, after, seat, name) {
      const who = name(seat);
      if (m >= L.SUIT) return `${who}: ${D.SUITS[m - L.SUIT]}`;
      if (m === L.DRAW) return before.skip ? `${who} sat out` : `${who} drew ${before.take || 1}`;
      return `${who}: ${card(m)}${after.hands[seat].length === 1 ? ', makaó' : ''}`;
    },
    events(before, m, after, seat, { say, feel, sound, tell }) {
      if (m >= L.SUIT) { say(seat, `${D.SUITS[m - L.SUIT][0].toUpperCase()}${D.SUITS[m - L.SUIT].slice(1)}, please!`); sound.merge(4); return; }
      if (m === L.DRAW) {
        if (before.skip) { sound.drop(); feel(seat, 'sad', 1100); say(seat, ['Hmpf.', 'I’ll sit out, then', 'Again?'][Math.floor(Math.random() * 3)], 0.7); return; }
        sound.whoosh();
        if (before.take) { feel(seat, 'angry', 1500); say(seat, before.take > 2 ? `${before.take} cards?!` : 'lose', before.take > 2 ? 1 : 0.6); }
        return;
      }
      sound.flip();
      const next = L.next(seat);
      if (after.phase === 'done') { feel(seat, 'happy', 2000); return; }
      if (after.hands[seat].length === 1) { say(seat, 'Makaó!'); feel(seat, 'happy', 1500); sound.merge(8); if (!seat) tell('Makaó! One card left'); return; }
      if (after.take) { feel(next, 'wow', 1000); say(seat, before.take ? `Make it ${after.take}!` : 'Two for you!', 0.6); sound.merge(5); } else if (after.skip) say(seat, 'You sit out!', 0.5);
    },
    result(s, name) {
      const [w] = s.winners;
      return { gains: [0, 1, 2, 3].map((p) => (p === w ? s.worth : 0)), title: w ? `${name(w)} wins` : 'You win', text: `${w ? 'All cards gone' : 'All your cards are gone'}. The others still hold ${s.worth}, one point for each.` };
    },
    advice: (s, m) => (m >= L.SUIT ? `I’d ask for ${D.SUITS[m - L.SUIT]}` : m === L.DRAW ? (s.take ? 'I’d take them' : s.skip ? 'I’d sit out' : 'I’d draw a card') : `I’d lay the ${card(m)}`),
  });
})();
