/* What Zsírozás shows and says. The table itself is shared/cardtable.js, the rules are in logic.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Deck;
  const card = (c) => D.leafName(L.suit(c), L.rank(c));
  const RANKS = ['aces', 'tens', 'kings', 'overs', 'unders', 'nines', 'eights', 'sevens'];
  /** Later rounds of the same trick lie a little to the side, so that all cards can be seen. */
  const lay = (trick) => window.createCardTable.trick(trick).map((c, i) => { const r = Math.floor(i / 4) * 0.3; return { ...c, x: c.x + r, y: c.y + r * 0.7, flat: [c.flat[0] + r, c.flat[1] + r * 0.3] }; });
  const stock = (s) => (s.stock.length ? [{ card: 'stock', x: 1.95, y: 1.15, flat: [2.15, 0.1], w: 0.72, back: true, text: s.stock.length, label: `Stock, ${s.stock.length} cards` }] : []);
  const fat = (cards) => cards.reduce((n, t) => n + L.worth(t.card), 0);

  window.Table = window.createCardTable({
    store: 'zsirozas-v1',
    aim: `First to ${L.GOAL} points`,
    over: (scores) => (Math.max(...scores) >= L.GOAL ? (scores[0] > scores[1] ? [0, 2] : [1, 3]) : null),
    face: (c) => D.leaf(L.suit(c), L.rank(c)),
    name: card,
    sort: (hand) => hand.slice().sort((a, b) => L.rank(a) - L.rank(b) || a - b),
    lying: (s) => stock(s).concat(lay(s.trick)),
    pause(before, m, after) {
      if (after.phase === 'more' || (after.trick.length && m !== L.STOP)) return null;
      const cards = m === L.STOP ? before.trick : before.trick.concat({ seat: before.turn, card: m });
      return { cards: stock(before).concat(lay(cards)), to: L.winner(cards), ms: m === L.STOP ? 500 : 1100 };
    },
    ask(s) {
      if (s.phase !== 'more') return null;
      return { text: `They would take it. Go on with ${L.rank(s.trick[0].card) === L.SEVEN ? 'a seven' : `one of your ${RANKS[L.rank(s.trick[0].card)]} or a seven`}?`, options: [{ label: 'Let it go', move: L.STOP, cls: 'main' }], cards: true, low: true };
    },
    why: (s) => `Only ${RANKS[L.rank(s.trick[0].card)]} and sevens go on`,
    tell(s, name) {
      if (s.phase === 'done') return '';
      if (s.turn) return `${name(s.turn)} is thinking…`;
      if (s.phase === 'more') return 'Go on or let it go?';
      if (!s.trick.length) return 'You lead. Play any card';
      const w = L.winner(s.trick);
      return `${w ? name(w) : 'You'} ${w ? 'would take' : 'have'} it so far${fat(s.trick) ? `: ${fat(s.trick)} in it` : ''}`;
    },
    tag: (s, seat) => (seat === 2 ? ['with', 'your partner'] : ''),
    board: (s) => `Fat<br><b>${s.points[0]} : ${s.points[1]}</b><br>we : they`,
    words: (before, m, after, seat, name) => (m === L.STOP ? `${name(seat)} let${seat ? 's' : ''} it go` : `${name(seat)}: ${card(m)}`),
    /** The partner may give advice. It only comes from the partner's own cards. */
    yours(s, { say }) {
      if (!s.trick.length || s.phase === 'more' || Math.random() < 0.35) return;
      const ours = L.winner(s.trick) % 2 === 0;
      const mine = s.hands[2].filter((c) => L.fits(c, s.trick[0].card)).length;
      const last = s.trick.length % 4 === 3;
      if (ours) say(2, last || mine ? 'Zsírt! Give it fat!' : 'No fat, please!');
      else if (mine && !last) say(2, 'No need to beat it!');
      else say(2, fat(s.trick) ? 'Üss! Beat it!' : 'No fat, please!');
    },
    events(before, m, after, seat, { say, feel, sound }) {
      if (m === L.STOP) { sound.drop(); } else sound.flip();
      if (before.phase === 'more' && m !== L.STOP) { say(seat, 'And once more!'); feel(seat, 'happy', 1200); sound.merge(6); }
      if (after.trick.length) {
        if (seat && L.rank(m) === L.SEVEN && before.trick.length && fat(before.trick)) { feel(seat, 'happy', 1000); say(seat, 'A seven!', 0.5); }
        return;
      }
      const cards = m === L.STOP ? before.trick : before.trick.concat({ seat, card: m });
      const won = L.winner(cards);
      if (fat(cards) < 20) return;
      feel(won, 'happy', 1300);
      const poor = cards.find((t) => t.seat % 2 !== won % 2 && L.worth(t.card));
      if (poor && Math.random() < 0.5) { feel(poor.seat, 'sad', 1500); say(poor.seat, 'lose', 0.6); } else say(won, 'take', 0.6);
    },
    result(s, name) {
      const won = s.winners.includes(0);
      const [a, b] = won ? [0, 1] : [1, 0];
      return {
        gains: [0, 1, 2, 3].map((p) => (s.winners.includes(p) ? s.worth : 0)),
        title: won ? `You and ${name(2)} win` : `${name(1)} and ${name(3)} win`,
        text: s.points[0] === s.points[1] ? 'Forty each. Then the last trick decides.' : `${s.points[a]} to ${s.points[b]}.${s.worth === 3 ? ` ${won ? 'They' : 'You'} got no trick at all: that is called naked.` : s.worth === 2 ? ` ${won ? 'They' : 'You'} got nothing worth counting: that is called bald.` : ''}`,
      };
    },
    advice: (s, m) => (m === L.STOP ? 'I’d let it go' : `I’d play the ${card(m)}`),
    moveOf: (s, c) => (c === 'stock' ? null : c),
  });
})();
