/*
 * Montana (also called Gaps) rules, deals and solver. No DOM access, so it also runs in Node.
 *
 * The table is a flat array of four lines, one per suit, each with a place for every rank
 * plus one spare. Cards are numbered suit by suit: 0 is the 2 of the first suit. -1 is a gap.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./deals.js'));
  else root.Logic = factory(root.DEALS);
})(typeof self !== 'undefined' ? self : this, function (DEALS) {
  'use strict';

  const SUITS = 4;
  const GAP = -1;

  const width = (ranks) => ranks + 1;
  const homeOf = (card, ranks) => Math.floor(card / ranks) * width(ranks) + (card % ranks);

  /** The only card that may go into this gap, or GAP if none can. */
  function cardFor(table, ranks, at) {
    const place = at % width(ranks);
    if (!place) return Math.floor(at / width(ranks)) * ranks; // a line starts with its own 2
    const left = table[at - 1];
    return left === GAP || left % ranks === ranks - 1 ? GAP : left + 1;
  }

  const gapsOf = (table) => table.reduce((gaps, card, i) => (card === GAP ? gaps.concat(i) : gaps), []);
  const openGaps = (table, ranks) => gapsOf(table).filter((at) => cardFor(table, ranks, at) !== GAP);

  /** Fills a gap. Returns null if no card fits there. */
  function fill(table, ranks, at) {
    if (table[at] !== GAP) return null;
    const card = cardFor(table, ranks, at);
    if (card === GAP) return null;
    const next = table.slice();
    next[table.indexOf(card)] = GAP;
    next[at] = card;
    return next;
  }

  const isHome = (table, ranks, at) => table[at] !== GAP && homeOf(table[at], ranks) === at;
  const cardsLeft = (table, ranks) => table.filter((card, i) => card !== GAP && homeOf(card, ranks) !== i).length;
  const isSolved = (table, ranks) => cardsLeft(table, ranks) === 0;

  /* ---------- Deals ---------- */

  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  const FULL = DEALS.findIndex((deal) => deal.startsWith('12 '));
  const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  /**
   * The same level is the same deal on every device. `suits` says which real suit each line
   * has, `fewest` is the exact minimum and `route` lists the gaps to fill to reach it.
   * After the last deal the full-deck ones come back with the suits swapped around.
   */
  function createLevel(level) {
    const index = level <= DEALS.length ? level - 1 : FULL + ((level - DEALS.length - 1) % (DEALS.length - FULL));
    const [ranks, seed, fewest, packed] = DEALS[index].split(' ').map((v, i) => (i < 3 ? Number(v) : v));
    const cells = [...Array(SUITS * width(ranks)).keys()].map((i) => (i < SUITS * ranks ? i : GAP));
    const table = shuffle(cells, rng(seed));
    let now = table;
    const route = [];
    for (let i = 0; i < fewest; i++) {
      const gap = (CODE.indexOf(packed[Math.floor(i / 3)]) >> (4 - 2 * (i % 3))) & 3;
      const at = gapsOf(now)[gap];
      route.push(at);
      now = fill(now, ranks, at);
    }
    return { ranks, table, route, fewest, suits: shuffle([0, 1, 2, 3], rng(level * 7919)) };
  }

  /* ---------- Solver ---------- */

  /**
   * Looks for a solution from any position. Call run(ms) until it returns true. `route` is
   * then a list of gaps to fill, or null. `impossible` is true when there certainly is none.
   */
  function findRoute(start, ranks, maxNodes = 250000) {
    const pack = (table) => String.fromCharCode(...table.map((card) => card + 66));
    const unpack = (key) => Array.from(key, (ch) => ch.charCodeAt(0) - 66);
    const first = pack(start);
    const known = new Map([[first, { g: 0, from: null, at: 0 }]]);
    const buckets = [];
    const add = (key, g, left) => {
      const f = g + left * 3; // leans towards getting cards home quickly
      (buckets[f] = buckets[f] || []).push({ key, g });
    };
    add(first, 0, cardsLeft(start, ranks));
    let f = 0;
    let nodes = 0;
    const search = { done: false, route: null, impossible: false, run };

    function run(ms = Infinity) {
      const end = Date.now() + ms;
      while (!search.done) {
        while (f < buckets.length && !(buckets[f] && buckets[f].length)) f++;
        if (f >= buckets.length) { search.done = true; search.impossible = true; break; }
        if (nodes > maxNodes) { search.done = true; break; }
        const { key, g } = buckets[f].pop();
        if (g > known.get(key).g) continue;
        const table = unpack(key);
        for (const at of openGaps(table, ranks)) {
          const next = fill(table, ranks, at);
          const nextKey = pack(next);
          const seen = known.get(nextKey);
          if (seen && seen.g <= g + 1) continue;
          known.set(nextKey, { g: g + 1, from: key, at });
          const left = cardsLeft(next, ranks);
          if (!left) {
            search.route = [];
            for (let k = nextKey; known.get(k).from !== null; k = known.get(k).from) search.route.unshift(known.get(k).at);
            search.done = true;
            break;
          }
          add(nextKey, g + 1, left);
          f = Math.min(f, g + 1 + left * 3);
        }
        if ((++nodes & 63) === 0 && Date.now() >= end) break;
      }
      return search.done;
    }
    return search;
  }

  /**
   * Gathers every card that is not in its final place and deals it again, with one gap right
   * after the finished part of each line.
   */
  function reshuffle(table, ranks, random = Math.random) {
    const w = width(ranks);
    const next = new Array(table.length).fill(null);
    const loose = [];
    for (let line = 0; line < SUITS; line++) {
      let done = 0;
      while (done < ranks && isHome(table, ranks, line * w + done)) done++;
      for (let i = 0; i < w; i++) {
        const card = table[line * w + i];
        if (i < done) next[line * w + i] = card;
        else if (card !== GAP) loose.push(card);
      }
      next[line * w + done] = GAP;
    }
    shuffle(loose, random);
    return next.map((card) => (card === null ? loose.pop() : card));
  }

  return {
    GAP, width, cardFor, openGaps, fill, isHome, isSolved, cardsLeft, createLevel, findRoute, reshuffle,
    DEALS: DEALS.length,
  };
});
