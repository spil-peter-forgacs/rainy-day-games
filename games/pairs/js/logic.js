/*
 * Rules of Pairs, without any drawing. `cards` holds the picture number of each card, every number twice.
 * The computer player remembers what was turned over, but forgets some of it, as people do.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TABLES = [
    { name: '6 pairs', pairs: 6 }, { name: '10 pairs', pairs: 10 }, { name: '15 pairs', pairs: 15 }, { name: '21 pairs', pairs: 21 },
    { name: 'Against the snail', pairs: 10, rival: 'snail', memory: 0.35 }, { name: 'Against the mouse', pairs: 12, rival: 'mouse', memory: 0.68 }, { name: 'Against the owl', pairs: 15, rival: 'owl', memory: 0.93 },
    { name: 'Two players', pairs: 12, two: true },
  ];
  function deal(pairs, pictures, random = Math.random) {
    const all = Array.from({ length: pictures }, (_, i) => i);
    const mix = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
    const chosen = mix(all).slice(0, pairs);
    return { cards: mix(chosen.concat(chosen)), taken: new Array(pairs * 2).fill(-1), open: [], turn: 0, tries: 0, seen: [], points: [0, 0] };
  }
  const copy = (s) => ({ ...s, taken: s.taken.slice(), open: s.open.slice(), seen: s.seen.slice(), points: s.points.slice() });
  const can = (s, i) => s.open.length < 2 && s.taken[i] < 0 && !s.open.includes(i);

  /** Turns a card over. With the second one it shows whether they belong together. */
  function flip(s, i, random = Math.random) {
    if (!can(s, i)) return '';
    s.open.push(i);
    s.seen = s.seen.filter((o) => o.i !== i).concat({ i, luck: random() });
    if (s.open.length < 2) return 'one';
    s.tries++;
    return s.cards[s.open[0]] === s.cards[s.open[1]] ? 'pair' : 'none';
  }
  /** Puts two open cards away or back. Who finds a pair goes on. */
  function close(s) {
    const [a, b] = s.open;
    s.open = [];
    if (s.cards[a] === s.cards[b]) { s.taken[a] = s.taken[b] = s.turn; s.points[s.turn]++; } else s.turn = 1 - s.turn;
    return s;
  }
  const done = (s) => s.taken.every((t) => t >= 0);

  /** The card a player with such a memory (0 to 1) turns next. He knows only cards that were seen before. */
  function think(s, memory, random = Math.random) {
    // Older cards are easier to forget; `luck` was drawn when the card was seen, so it is not known at one time and gone at another.
    const known = s.seen.filter((o, k) => s.taken[o.i] < 0 && o.luck < memory ** (1 + (s.seen.length - 1 - k) * 0.12));
    const free = s.cards.map((_, i) => i).filter((i) => can(s, i));
    if (s.open.length) {
      const mate = known.find((o) => o.i !== s.open[0] && s.cards[o.i] === s.cards[s.open[0]]);
      if (mate) return mate.i;
      const fresh = free.filter((i) => !s.seen.some((o) => o.i === i));
      return (fresh.length ? fresh : free)[Math.floor(random() * (fresh.length || free.length))];
    }
    for (const a of known) if (known.some((b) => b.i !== a.i && s.cards[a.i] === s.cards[b.i])) return a.i;
    const fresh = free.filter((i) => !s.seen.some((o) => o.i === i));
    return (fresh.length ? fresh : free)[Math.floor(random() * (fresh.length || free.length))];
  }
  /** Columns and rows for so many cards in a space so wide and high. */
  function grid(n, wide, high) {
    let best = null;
    for (let cols = 2; cols <= n; cols++) { const rows = Math.ceil(n / cols); const size = Math.min(wide / cols, high / rows); if (!best || size > best.size + 0.01 || (Math.abs(size - best.size) < 0.01 && cols * rows < best.cols * best.rows)) best = { cols, rows, size }; }
    return best;
  }
  return { TABLES, deal, copy, can, flip, close, done, think, grid };
});
