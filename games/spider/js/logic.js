/*
 * Rules of Spider and a solver, without any drawing. There are 104 cards, two packs or their suits folded together: the
 * card with number i has the face `faces[i]`, suit * 13 + rank, rank 0 is the ace. A game is { piles: 10 x { down, up },
 * stock: five hands of ten, home: finished suits }. A move is 'deal' or { from, to, n }.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const suitOf = (f) => Math.floor(f / 13);
  const rankOf = (f) => f % 13;
  const last = (list) => list[list.length - 1];

  function deal(seed, suits) {
    let s = (seed * 5813 + suits) | 0;
    const random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const faces = Array.from({ length: 104 }, (_, i) => [[0], [0, 1], [0, 1, 2, 3]][suits === 4 ? 2 : suits - 1][Math.floor(i / 13) % suits] * 13 + (i % 13));
    const cards = Array.from({ length: 104 }, (_, i) => i);
    for (let i = 103; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    const piles = Array.from({ length: 10 }, (_, i) => { const down = cards.splice(0, i < 4 ? 5 : 4); return { down, up: cards.splice(0, 1) }; });
    return { faces, start: { piles, stock: Array.from({ length: 5 }, () => cards.splice(0, 10)), home: [] } };
  }
  const copy = (g) => ({ piles: g.piles.map((p) => ({ down: p.down.slice(), up: p.up.slice() })), stock: g.stock.map((h) => h.slice()), home: g.home.map((h) => h.slice()) });
  const isDone = (g) => g.home.length === 8;

  /** All rules for one deal of cards. */
  function rules(faces) {
    /** How many cards at the end of a pile are of one suit and in order: they move together. */
    function row(up) { let n = up.length ? 1 : 0; while (n < up.length && faces[up[up.length - n]] + 1 === faces[up[up.length - n - 1]] && rankOf(faces[up[up.length - n]]) < 12) n++; return n; }
    const fits = (g, card, to) => { const { up } = g.piles[to]; return !up.length || rankOf(faces[card]) + 1 === rankOf(faces[last(up)]); };
    function taken(g, move) {
      if (move === 'deal') return g.stock.length && g.piles.every((p) => p.up.length) ? last(g.stock) : null;
      const { from, to, n = 1 } = move;
      if (typeof from !== 'number' || typeof to !== 'number' || from === to) return null;
      const { up } = g.piles[from];
      if (!n || n > row(up)) return null;
      const cards = up.slice(-n);
      return fits(g, cards[0], to) ? cards : null;
    }
    /** Full suits go away and hidden cards turn over. */
    function settle(g, i) {
      const p = g.piles[i];
      if (row(p.up) === 13) g.home.push(p.up.splice(-13).reverse());
      if (!p.up.length && p.down.length) p.up.push(p.down.pop());
    }
    function play(g, move) {
      const cards = taken(g, move);
      if (!cards) return null;
      const next = copy(g);
      if (move === 'deal') { next.stock.pop().forEach((c, i) => next.piles[i].up.push(c)); next.piles.forEach((_, i) => settle(next, i)); return next; }
      next.piles[move.from].up.splice(-cards.length);
      next.piles[move.to].up.push(...cards);
      settle(next, move.to);
      settle(next, move.from);
      return next;
    }
    /** Where a tap sends cards: onto the same suit, onto another one, or to an empty pile. */
    function autoMove(g, from, n) {
      const card = g.piles[from].up[g.piles[from].up.length - n];
      const score = (to) => { const { up } = g.piles[to]; if (!up.length) return 1; return suitOf(faces[last(up)]) === suitOf(faces[card]) ? 100 + row(up) : 50; };
      const goals = g.piles.map((_, i) => i).filter((to) => taken(g, { from, to, n }) && !(!g.piles[to].up.length && !g.piles[from].down.length && g.piles[from].up.length === n));
      goals.sort((a, b) => score(b) - score(a));
      return goals.length ? { from, to: goals[0], n } : null;
    }

    /* ---------- The solver ---------- */

    function guess(g) {
      let v = -g.home.length * 60;
      for (const p of g.piles) {
        v += p.down.length * 9;
        if (!p.up.length) { v -= 12; continue; }
        for (let i = 1; i < p.up.length; i++) { const [a, b] = [faces[p.up[i - 1]], faces[p.up[i]]]; if (b + 1 === a && rankOf(a)) v -= 4; else if (rankOf(b) + 1 === rankOf(a)) v += 0.5; else v += 6 + (p.down.length ? 1 : 0); }
        if (!p.down.length && rankOf(faces[p.up[0]]) === 12) v -= 6;
      }
      return v + g.stock.length * 3;
    }
    const key = (g) => `${g.piles.map((p) => `${p.down.length}${String.fromCharCode(...p.up.map((c) => faces[c] + 48))}`).sort().join('|')}${g.stock.length}`;
    function moves(g) {
      const list = [];
      let hole = false;
      g.piles.forEach((p, from) => {
        const long = row(p.up);
        if (!long) return;
        g.piles.forEach((q, to) => {
          if (to === from) return;
          if (!q.up.length) { if (hole && to !== g.piles.findIndex((x) => !x.up.length)) return; if (long < p.up.length || p.down.length) list.push({ from, to, n: long }); return; }
          const want = rankOf(faces[last(q.up)]) - 1;
          const n = want - rankOf(faces[last(p.up)]) + 1;
          if (n < 1 || n > long) return;
          const same = suitOf(faces[last(q.up)]) === suitOf(faces[last(p.up)]);
          if (n < long && !(same && row(q.up) + n > long)) return; // parting a row only pays when it gets longer elsewhere
          list.push({ from, to, n });
        });
        hole = hole || !p.up.length;
      });
      if (taken(g, 'deal')) list.push('deal');
      return list;
    }
    function search(start, most = 6000) {
      const heap = [];
      const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
      const pop = () => { const top = heap[0]; const end = heap.pop(); if (heap.length) { heap[0] = end; let i = 0; for (;;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k].f < heap[m].f) m = k; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
      const seen = new Set([key(start)]);
      push({ g: start, node: null, n: 0, f: 0 });
      const way = (node) => { const list = []; for (let n = node; n; n = n.before) list.unshift(n.move); return list; };
      if (isDone(start)) return [];
      for (let count = 0; heap.length && count < most; count++) {
        const { g, node, n } = pop();
        for (const move of moves(g)) {
          const next = play(g, move);
          const k = key(next);
          if (seen.has(k)) continue;
          seen.add(k);
          const e = { move, before: node };
          if (isDone(next)) return way(e);
          push({ g: next, node: e, n: n + 1, f: guess(next) + (n + 1) * 0.25 });
        }
      }
      return null;
    }
    return { faces, row, taken, play, autoMove, search, easyMove: () => null };
  }

  // suits:seed:moves of deals that a program has won
  const DEALS = '1:1:114 1:2:128 1:3:112 1:4:121 1:5:113 1:6:113 1:8:119 1:9:114 1:10:122 2:1:174 2:2:157 1:11:116 2:4:185 2:5:162 1:12:119 2:6:180 2:7:202 1:13:114 2:8:164 2:11:193 1:14:116 2:12:180 2:13:181 1:15:121 4:3:219 1:16:125 2:15:159 2:16:135 2:18:179 4:13:229 1:17:115 2:19:154 2:20:161 2:21:171 4:14:234 1:18:109 2:22:184 2:23:177 2:24:159 4:16:250 1:19:116 2:25:189 2:26:166 2:27:162 4:18:214 1:20:121 2:28:158 2:29:165 2:30:168 4:21:213 1:21:117 2:31:158 2:32:146 2:33:179 4:22:253 1:22:126 2:34:160 2:36:172 2:37:156 4:27:213 1:23:114 2:38:180 2:40:144 2:42:148 4:32:265 1:24:108 2:43:175 2:44:157 2:45:160 4:47:221 1:25:124 2:46:150 2:47:182 2:48:191 4:50:236 1:26:122 2:50:158 2:51:157 2:52:164 4:51:199'.split(' ').map((d) => d.split(':').map(Number));
  function createLevel(number) { const [suits, seed, target] = DEALS[(number - 1) % DEALS.length]; const { faces, start } = deal(seed, suits); return { number, suits, target, start, ...rules(faces) }; }
  return { suitOf, rankOf, deal, copy, isDone, rules, createLevel, DEALS };
});
