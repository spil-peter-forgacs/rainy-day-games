/*
 * Rules of solitaire (Klondike) and a solver, without any drawing.
 *
 * Cards are 0 to 51: suit * 13 + rank, rank 0 is the ace. Suits 0 and 2 are black, 1 and 3 red.
 * A game is { stock, waste, home, piles }: `stock` is face down and dealt from its end, `home` has
 * the number of cards per suit that have gone home, and every pile is { down, up }.
 * A move is 'draw', or { from, to, n }: places are 'w' for the waste, 0 to 6 for a pile and 'h0'
 * to 'h3' for the four homes; `n` cards move together.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./deals.js'));
  else root.Logic = factory(root.DEALS);
})(typeof self !== 'undefined' ? self : this, function (DEALS) {
  'use strict';

  const suitOf = (card) => Math.floor(card / 13);
  const rankOf = (card) => card % 13;
  const isRed = (card) => suitOf(card) % 2 === 1;
  /** Whether a card may lie on another one in a pile. */
  const goesOn = (card, below) => rankOf(card) + 1 === rankOf(below) && isRed(card) !== isRed(below);

  function shuffle(seed) {
    let s = (seed * 9176 + 77) | 0;
    const random = () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const cards = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  }

  function deal(seed) {
    const cards = shuffle(seed);
    const piles = Array.from({ length: 7 }, (_, i) => { const down = cards.splice(0, i); return { down, up: cards.splice(0, 1) }; });
    return { stock: cards, waste: [], home: [0, 0, 0, 0], piles };
  }

  /** Level 1 to DEALS.length can surely be won when one card is dealt at a time; so can those after. */
  function createLevel(number) {
    const [seed, target] = DEALS[(number - 1) % DEALS.length];
    return { number, target, start: deal(seed) };
  }

  const copy = (g) => ({ stock: g.stock.slice(), waste: g.waste.slice(), home: g.home.slice(), piles: g.piles.map((p) => ({ down: p.down.slice(), up: p.up.slice() })) });
  const isDone = (g) => g.home.every((n) => n === 13);
  const fitsHome = (g, card) => g.home[suitOf(card)] === rankOf(card);
  const fitsPile = (g, card, i) => { const { up } = g.piles[i]; return up.length ? goesOn(card, up[up.length - 1]) : rankOf(card) === 12; };

  /** The cards a move would take, or null when it is not allowed. */
  function taken(g, { from, to, n = 1 }) {
    let cards;
    if (from === 'w') cards = g.waste.slice(-1);
    else if (typeof from === 'string') { const s = Number(from[1]); cards = g.home[s] ? [s * 13 + g.home[s] - 1] : []; } else cards = g.piles[from].up.slice(-n);
    if (cards.length !== n || from === to) return null;
    if (typeof to === 'string') return n === 1 && to !== 'w' && Number(to[1]) === suitOf(cards[0]) && fitsHome(g, cards[0]) ? cards : null;
    return fitsPile(g, cards[0], to) ? cards : null;
  }

  /** Plays a move. Returns the new game with `turned`, the pile where a card was turned over, or null. */
  function play(before, move, count = 1) {
    const g = copy(before);
    if (move === 'draw') {
      if (!g.stock.length) {
        if (!g.waste.length) return null;
        g.stock = g.waste.reverse();
        g.waste = [];
        return g;
      }
      for (let i = 0; i < count && g.stock.length; i++) g.waste.push(g.stock.pop());
      return g;
    }
    const cards = taken(g, move);
    if (!cards) return null;
    const { from, to } = move;
    if (from === 'w') g.waste.pop();
    else if (typeof from === 'string') g.home[from[1]]--;
    else {
      const pile = g.piles[from];
      pile.up.splice(-cards.length);
      if (!pile.up.length && pile.down.length) { pile.up.push(pile.down.pop()); g.turned = from; }
    }
    if (typeof to === 'string') g.home[to[1]]++; else g.piles[to].up.push(...cards);
    return g;
  }

  /** When everything lies open the rest is easy: the next card that can go home. */
  function easyMove(g) {
    if (g.stock.length || g.waste.length > 1 || g.piles.some((p) => p.down.length)) return null;
    return homeMove(g);
  }
  function homeMove(g) {
    const ends = g.waste.length ? [['w', g.waste[g.waste.length - 1]]] : [];
    g.piles.forEach((p, i) => { if (p.up.length) ends.push([i, p.up[p.up.length - 1]]); });
    const best = ends.filter(([, card]) => fitsHome(g, card)).sort((a, b) => rankOf(a[1]) - rankOf(b[1]))[0];
    return best ? { from: best[0], to: `h${suitOf(best[1])}`, n: 1 } : null;
  }

  /** The best place for these cards when they are just tapped, or null. */
  function autoMove(g, from, n) {
    const cards = from === 'w' ? g.waste.slice(-1) : typeof from === 'string' ? [] : g.piles[from].up.slice(-n);
    if (!cards.length) return null;
    if (n === 1 && fitsHome(g, cards[0])) return { from, to: `h${suitOf(cards[0])}`, n };
    const whole = typeof from === 'number' && n === g.piles[from].up.length && !g.piles[from].down.length;
    const spots = [0, 1, 2, 3, 4, 5, 6].filter((i) => i !== from && fitsPile(g, cards[0], i) && !(whole && !g.piles[i].up.length));
    if (!spots.length) return null;
    spots.sort((a, b) => (g.piles[b].up.length ? 1 : 0) - (g.piles[a].up.length ? 1 : 0) || g.piles[b].down.length - g.piles[a].down.length);
    return { from, to: spots[0], n };
  }

  /* ---------- Solver, for one card at a time ---------- */

  /**
   * Looks for a way to win. With one card at a time every card of the stock can be reached, so they
   * are simply a set of cards to choose from. Returns a list of { card, to, n } where `card` is the
   * first one to move and `to` a pile or 'h', or null when nothing was found within `most` steps.
   */
  function search(game, most = 6000) {
    const start = { talon: game.waste.concat(game.stock.slice().reverse()), home: game.home.slice(), piles: game.piles.map((p) => ({ down: p.down.slice(), up: p.up.slice() })), route: null, count: 0 };
    const keyOf = (s) => `${s.home.join()}|${s.piles.map((p) => `${p.down.length}.${p.up.join('.')}`).sort().join('|')}|${s.talon.length}`;
    const valueOf = (s) => {
      let v = 0;
      for (const p of s.piles) {
        v += p.down.length * p.down.length * 0.6 + p.down.length * 6;
        if (!p.down.length && !p.up.length) v -= 3;
        // low cards buried below others are bad
        p.down.forEach((c, i) => { if (rankOf(c) < 3) v += (p.down.length - i) * 0.8; });
      }
      v += s.talon.length * 1.5;
      v -= s.home.reduce((a, b) => a + b, 0) * 1.8;
      v += (Math.max(...s.home) - Math.min(...s.home)) * 0.7;
      return v + s.count * 0.12;
    };
    const buckets = new Map();
    let low = Infinity;
    const put = (s) => { const f = Math.round(valueOf(s) * 2); if (!buckets.has(f)) buckets.set(f, []); buckets.get(f).push(s); if (f < low) low = f; };
    const seen = new Set([keyOf(start)]);
    put(start);
    for (let steps = 0; steps < most; steps++) {
      while (buckets.size && !(buckets.get(low) || []).length) { buckets.delete(low); low = Math.min(...buckets.keys()); }
      if (!buckets.size) return null;
      const s = buckets.get(low).pop();
      if (s.home.every((n) => n === 13) || (!s.talon.length && s.piles.every((p) => !p.down.length))) {
        const route = [];
        for (let r = s; r.route; r = r.from) route.unshift(r.route);
        return route;
      }
      const go = (card, to, n, change) => {
        const next = { talon: s.talon, home: s.home, piles: s.piles.slice(), from: s, route: { card, to, n }, count: s.count + 1 };
        change(next);
        const key = keyOf(next);
        if (seen.has(key)) return;
        seen.add(key);
        put(next);
      };
      const take = (next, i, n) => {
        const { down, up } = next.piles[i];
        const left = up.slice(0, up.length - n);
        next.piles[i] = left.length || !down.length ? { down, up: left } : { down: down.slice(0, -1), up: down.slice(-1) };
      };
      const lay = (next, i, cards) => { next.piles[i] = { down: next.piles[i].down, up: next.piles[i].up.concat(cards) }; };
      const goHome = (next, card) => { next.home = next.home.slice(); next.home[suitOf(card)]++; };
      const can = (card, i) => { const { up } = s.piles[i]; return up.length ? goesOn(card, up[up.length - 1]) : rankOf(card) === 12; };
      const firstEmpty = s.piles.findIndex((p) => !p.up.length);
      s.piles.forEach((p, i) => {
        if (!p.up.length) return;
        const last = p.up[p.up.length - 1];
        if (s.home[suitOf(last)] === rankOf(last)) go(last, 'h', 1, (next) => { take(next, i, 1); goHome(next, last); });
        for (let k = 0; k < p.up.length; k++) {
          const card = p.up[k];
          const n = p.up.length - k;
          if (k && !(s.home[suitOf(p.up[k - 1])] === rankOf(p.up[k - 1]))) continue; // splitting only helps to free a card for home
          if (!k && !p.down.length && rankOf(card) === 12) continue;
          s.piles.forEach((q, j) => {
            if (j === i || !can(card, j) || (!q.up.length && j !== firstEmpty)) return;
            go(card, j, n, (next) => { take(next, i, n); lay(next, j, p.up.slice(k)); });
          });
        }
      });
      s.talon.forEach((card, t) => {
        const without = (next) => { next.talon = s.talon.slice(0, t).concat(s.talon.slice(t + 1)); };
        if (s.home[suitOf(card)] === rankOf(card)) go(card, 'h', 1, (next) => { without(next); goHome(next, card); });
        for (let j = 0; j < 7; j++) if (can(card, j) && (s.piles[j].up.length || j === firstEmpty)) go(card, j, 1, (next) => { without(next); lay(next, j, [card]); });
      });
    }
    return null;
  }

  /** Turns the first step of a found way into a real move, which may be a draw. */
  function realMove(g, { card, to, n }) {
    const goal = to === 'h' ? `h${suitOf(card)}` : to;
    const i = g.piles.findIndex((p) => p.up.includes(card));
    if (i >= 0) return { from: i, to: goal, n };
    if (g.waste[g.waste.length - 1] === card) return { from: 'w', to: goal, n: 1 };
    return 'draw';
  }

  /** Plays a found way to the end and counts the moves. Dealing from the stock is free. */
  function follow(game, route) {
    let g = game;
    let moves = 0;
    const list = [];
    for (const step of route) {
      for (let k = 0; k < 120; k++) {
        const move = realMove(g, step);
        const next = play(g, move);
        if (!next) return null;
        g = next;
        list.push(move);
        if (move === 'draw') continue;
        moves++;
        break;
      }
    }
    for (let move = homeMove(g); move; move = homeMove(g)) { g = play(g, move); moves++; list.push(move); }
    return { game: g, moves, list };
  }

  return { suitOf, rankOf, isRed, goesOn, deal, createLevel, isDone, fitsHome, fitsPile, taken, play, easyMove, homeMove, autoMove, search, realMove, follow };
});
