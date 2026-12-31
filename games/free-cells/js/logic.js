/*
 * Rules of Free Cells and a solver, without any drawing. Cards are suit * 13 + rank, rank 0 is the ace, suits 1 and 3 red.
 * A game is { piles: 8 lists, cells: 4 cards or -1, home: cards home for each suit }. A move is { from, to, n }: places are
 * 0 to 7 for a pile, 'c0' to 'c3' for a cell and 'h' for home; `n` cards of a row move together when there is room.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const suitOf = (c) => Math.floor(c / 13);
  const rankOf = (c) => c % 13;
  const goesOn = (card, below) => rankOf(card) + 1 === rankOf(below) && (suitOf(card) + suitOf(below)) % 2 === 1;
  const last = (list) => list[list.length - 1];

  function shuffle(seed) {
    let s = (seed * 7349 + 41) | 0;
    const random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const cards = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    return cards;
  }
  function deal(seed) { const piles = Array.from({ length: 8 }, () => []); shuffle(seed).forEach((c, i) => piles[i % 8].push(c)); return { piles, cells: [-1, -1, -1, -1], home: [0, 0, 0, 0] }; }
  const copy = (g) => ({ piles: g.piles.map((p) => p.slice()), cells: g.cells.slice(), home: g.home.slice() });
  const isDone = (g) => g.home.every((n) => n === 13);
  const fitsHome = (g, c) => g.home[suitOf(c)] === rankOf(c);
  /** How many cards at the end of a pile are in order. */
  function row(pile) { let n = pile.length ? 1 : 0; while (n < pile.length && goesOn(pile[pile.length - n], pile[pile.length - n - 1])) n++; return n; }
  /** How many cards may move at once: free cells help, and empty piles double. */
  function room(g, to) { const cells = g.cells.filter((c) => c < 0).length; const empty = g.piles.filter((p, i) => !p.length && i !== to).length; return (cells + 1) << empty; }

  /** The cards a move would take, or null when it is not allowed. */
  function taken(g, { from, to, n = 1 }) {
    if (from === to) return null;
    const cards = typeof from === 'string' ? [g.cells[+from[1]]] : g.piles[from].slice(-n);
    if (cards.length !== n || cards[0] < 0 || cards[0] === undefined || (typeof from === 'number' && n > row(g.piles[from]))) return null;
    if (to === 'h') return n === 1 && fitsHome(g, cards[0]) ? cards : null;
    if (typeof to === 'string') return n === 1 && g.cells[+to[1]] < 0 ? cards : null;
    if (g.piles[to].length && !goesOn(cards[0], last(g.piles[to]))) return null;
    return n <= room(g, to) ? cards : null;
  }
  function play(g, move) {
    const cards = taken(g, move);
    if (!cards) return null;
    const next = copy(g);
    if (typeof move.from === 'string') next.cells[+move.from[1]] = -1; else next.piles[move.from].splice(-cards.length);
    if (move.to === 'h') next.home[suitOf(cards[0])]++; else if (typeof move.to === 'string') next.cells[+move.to[1]] = cards[0]; else next.piles[move.to].push(...cards);
    return next;
  }
  /** Where a tap sends a card: home, onto a pile, or into a cell. */
  function autoMove(g, from, n = 1) {
    const goals = (n === 1 ? ['h'] : []).concat(g.piles.map((_, i) => i).filter((i) => g.piles[i].length), g.piles.findIndex((p) => !p.length), n === 1 && typeof from === 'number' ? ['c0', 'c1', 'c2', 'c3'] : []);
    for (const to of goals) if (to !== -1 && !(typeof to === 'number' && !g.piles[to].length && typeof from === 'number' && g.piles[from].length === n) && taken(g, { from, to, n })) return { from, to, n };
    return null;
  }
  /** Cards that nobody can need any more go home by themselves. */
  function easyMove(g) {
    const safe = (c) => fitsHome(g, c) && (rankOf(c) < 2 || [0, 1, 2, 3].every((s) => (s + suitOf(c)) % 2 === 0 || g.home[s] >= rankOf(c)));
    for (let i = 0; i < 4; i++) if (g.cells[i] >= 0 && safe(g.cells[i])) return { from: `c${i}`, to: 'h', n: 1 };
    for (let i = 0; i < 8; i++) if (g.piles[i].length && safe(last(g.piles[i]))) return { from: i, to: 'h', n: 1 };
    return null;
  }

  /* ---------- The solver: the most promising game first ---------- */

  const key = (g) => `${g.piles.map((p) => String.fromCharCode(...p.map((c) => c + 40))).sort().join('|')}/${g.cells.slice().sort((a, b) => a - b).join()}`;
  function guess(g) {
    let v = 0;
    for (let s = 0; s < 4; s++) v += (13 - g.home[s]) * 4;
    for (const p of g.piles) {
      // Low cards under others are what makes it hard.
      let low = 99;
      for (let i = 0; i < p.length; i++) { const c = p[i]; const wait = rankOf(c) - g.home[suitOf(c)]; if (low < wait) v += 1; low = Math.min(low, wait); if (i && !goesOn(c, p[i - 1])) v += 1.6; }
      if (!p.length) v -= 3;
    }
    for (const c of g.cells) if (c >= 0) v += 2.4;
    return v;
  }
  function moves(g) {
    const list = [];
    const empty = g.piles.findIndex((p) => !p.length);
    const free = g.cells.findIndex((c) => c < 0);
    const goals = (from, c, n) => { g.piles.forEach((p, i) => { if (i !== from && p.length && goesOn(c, last(p)) && n <= room(g, i)) list.push({ from, to: i, n }); }); };
    g.cells.forEach((c, i) => { if (c < 0) return; if (fitsHome(g, c)) list.push({ from: `c${i}`, to: 'h', n: 1 }); goals(`c${i}`, c, 1); if (empty >= 0) list.push({ from: `c${i}`, to: empty, n: 1 }); });
    g.piles.forEach((p, i) => {
      if (!p.length) return;
      if (fitsHome(g, last(p))) list.push({ from: i, to: 'h', n: 1 });
      const long = row(p);
      for (let n = 1; n <= long; n++) goals(i, p[p.length - n], n);
      if (empty >= 0 && long < p.length) for (let n = Math.min(long, room(g, empty)); n > 0; n--) { list.push({ from: i, to: empty, n }); if (n === long) break; }
      if (free >= 0) list.push({ from: i, to: `c${free}`, n: 1 });
    });
    return list;
  }
  /** A way to win as a list of moves, or null. */
  function search(start, most = 20000) {
    const heap = [];
    const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0]; const end = heap.pop(); if (heap.length) { heap[0] = end; let i = 0; for (;;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k].f < heap[m].f) m = k; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const seen = new Set();
    const settle = (g, node) => { for (let m = easyMove(g); m; m = easyMove(g)) { g = play(g, m); node = { move: m, before: node, free: true, n: node ? node.n : 0 }; } return [g, node]; };
    const add = (g0, node0) => { const [g, node] = settle(g0, node0); const k = key(g); if (seen.has(k)) return null; seen.add(k); if (isDone(g)) return node; push({ g, node, f: guess(g) + (node ? node.n : 0) * 0.35 }); return null; };
    const way = (node) => { const list = []; for (let n = node; n; n = n.before) list.unshift(n.move); return list; };
    const at = add(start, null);
    if (at) return way(at);
    for (let count = 0; heap.length && count < most; count++) {
      const { g, node } = pop();
      for (const m of moves(g)) { const won = add(play(g, m), { move: m, before: node, n: (node ? node.n : 0) + 1 }); if (won) return way(won); }
    }
    return null;
  }

  // seed:moves of deals that a program has won
  const DEALS = '1:56 2:53 3:62 4:46 5:62 6:61 7:53 8:57 9:72 10:58 11:41 12:44 13:81 14:42 15:57 16:45 17:39 18:57 20:60 21:43 22:50 23:53 24:56 25:69 26:42 27:56 28:60 29:61 30:72 31:68 32:53 33:37 34:53 35:45 36:58 37:51 38:53 39:58 40:57 41:53 42:77 43:44 44:57 45:46 46:55 47:54 48:36 49:71 50:48 51:44 52:64 53:52 54:59 55:50 56:56 57:52 58:56 59:48 60:78 61:56 62:55 63:56 64:55 66:59 67:41 68:53 69:57 70:58 71:45 72:46 73:61 74:49 75:65 76:44 77:50 78:50 79:51 80:55 81:53 82:57 83:61 84:43 85:37 86:53 87:51 88:51 89:55 90:56 91:60 92:54 93:53 94:40 95:49 96:55 97:58 98:48 99:68 100:65 101:46 102:49 103:40 104:57 105:44 106:70 107:60 108:45 109:57 110:48 111:44 112:49 113:59 114:51 115:46 116:53 117:35 118:49 119:52 120:43 121:77 122:58'.split(' ').map((d) => d.split(':').map(Number));
  function createLevel(number) { const [seed, target] = DEALS[(number - 1) % DEALS.length]; return { number, target, start: deal(seed) }; }
  return { suitOf, rankOf, goesOn, deal, copy, isDone, row, room, taken, play, autoMove, easyMove, search, createLevel, DEALS };
});
