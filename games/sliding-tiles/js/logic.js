/*
 * Rules and solver of Sliding Tiles, without any drawing.
 *
 * `cells[place]` is the tile on a place, row by row; tile n belongs on place n, and the highest
 * number is the gap. Only tiles beside the gap can move into it.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // [first level, columns, rows]
  const CURVE = [[1, 3, 3], [6, 3, 4], [12, 4, 4], [30, 4, 5], [55, 5, 5], [90, 5, 6], [140, 6, 6]];

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const near = (w, h, c) => {
    const x = c % w;
    const list = [];
    if (x > 0) list.push(c - 1);
    if (x < w - 1) list.push(c + 1);
    if (c >= w) list.push(c - w);
    if (c < w * (h - 1)) list.push(c + w);
    return list;
  };

  /** Half of all orders can never be sorted; this tells which. */
  function isSolvable({ w, h }, cells) {
    const gap = cells.indexOf(w * h - 1);
    let odd = 0;
    const seen = new Set();
    cells.forEach((_, i) => { for (let k = i, n = 0; !seen.has(k); k = cells[k], n++) { seen.add(k); if (n) odd ^= 1; } });
    const steps = w - 1 - (gap % w) + h - 1 - Math.floor(gap / w);
    return odd === steps % 2;
  }

  function createLevel(number) {
    const [, w, h] = CURVE.filter(([from]) => number >= from).pop();
    const random = rng(number * 7237 + 11);
    const size = w * h;
    const level = { number, w, h };
    if (number <= 3) { // the first ones are only a few steps away
      let cells = Array.from({ length: size }, (_, i) => i);
      let last = -1;
      for (let i = 0; i < 4 + number * 6; i++) {
        const gap = cells.indexOf(size - 1);
        const list = near(w, h, gap).filter((c) => c !== last);
        const c = list[Math.floor(random() * list.length)];
        last = gap;
        cells = slide(level, cells, c);
      }
      if (!isDone(cells)) return { ...level, start: cells };
    }
    const cells = Array.from({ length: size }, (_, i) => i);
    for (let i = size - 2; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const at = Math.floor(random() * size); // the gap goes somewhere too
    [cells[at], cells[size - 1]] = [cells[size - 1], cells[at]];
    if (!isSolvable(level, cells)) {
      const [a, b] = cells.map((t, i) => i).filter((i) => cells[i] !== size - 1);
      [cells[a], cells[b]] = [cells[b], cells[a]];
    }
    return { ...level, start: cells };
  }

  const isDone = (cells) => cells.every((t, i) => t === i);

  /** Slides everything between the tapped place and the gap. Returns null when they are not in one line. */
  function slide({ w }, cells, place) {
    const gap = cells.indexOf(cells.length - 1);
    if (place === gap) return null;
    const sameRow = Math.floor(place / w) === Math.floor(gap / w);
    if (!sameRow && place % w !== gap % w) return null;
    const step = (sameRow ? 1 : w) * Math.sign(place - gap);
    const next = cells.slice();
    for (let c = gap; c !== place; c += step) next[c] = next[c + step];
    next[place] = cells.length - 1;
    return next;
  }

  /* ---------- Solver ---------- */

  /** Shortest way for the gap to bring some tiles to their places while others stay fixed. */
  function bring({ w, h }, cells, wanted, fixed) {
    const gapTile = cells.length - 1;
    const start = [cells.indexOf(gapTile)].concat(wanted.map(([tile]) => cells.indexOf(tile)));
    const done = (s) => wanted.every(([, place], i) => s[i + 1] === place);
    if (done(start)) return [];
    const size = w * h;
    const keyOf = (s) => s.reduce((k, c) => k * size + c, 0);
    const came = new Map([[keyOf(start), null]]);
    const queue = [start];
    for (const s of queue) {
      for (const c of near(w, h, s[0])) {
        if (fixed.has(c)) continue;
        const next = s.map((v, i) => (i ? (v === c ? s[0] : v) : c));
        const key = keyOf(next);
        if (came.has(key)) continue;
        came.set(key, [keyOf(s), c]);
        if (done(next)) {
          const way = [];
          for (let k = key; came.get(k); [k] = came.get(k)) way.unshift(came.get(k)[1]);
          return way;
        }
        queue.push(next);
      }
    }
    return null;
  }

  /** The very shortest way for what is left, at most 3 x 3, looking at how far tiles have to go. */
  function finishOff({ w, h }, cells, fixed) {
    const gapTile = cells.length - 1;
    const free = cells.map((_, c) => c).filter((c) => !fixed.has(c));
    const far = (state) => free.reduce((sum, c) => {
      const t = state[c];
      return t === gapTile ? sum : sum + Math.abs((t % w) - (c % w)) + Math.abs(Math.floor(t / w) - Math.floor(c / w));
    }, 0);
    const buckets = [];
    const put = (node) => { const f = node.steps + node.far; (buckets[f] = buckets[f] || []).push(node); };
    const best = new Map();
    put({ state: cells, gap: cells.indexOf(gapTile), steps: 0, far: far(cells), from: null, move: -1 });
    for (let f = 0; f < 200; f++) {
      while (buckets[f] && buckets[f].length) {
        const node = buckets[f].pop();
        if (!node.far) {
          const way = [];
          for (let k = node; k.from; k = k.from) way.unshift(k.move);
          return way;
        }
        const key = free.map((c) => node.state[c]).join();
        if (best.has(key) && best.get(key) <= node.steps) continue;
        best.set(key, node.steps);
        for (const c of near(w, h, node.gap)) {
          if (fixed.has(c)) continue;
          const state = node.state.slice();
          state[node.gap] = state[c];
          state[c] = gapTile;
          put({ state, gap: c, steps: node.steps + 1, far: far(state), from: node, move: c });
        }
      }
    }
    return null;
  }

  /** Solves row by row and column by column, then the last corner in the shortest way. */
  function attempt(level, start, columnsFirst) {
    const { w, h } = level;
    let cells = start;
    const route = [];
    const fixed = new Set();
    const go = (way) => { for (const c of way) { cells = slide(level, cells, c); route.push(c); } };
    let [top, left] = [0, 0];
    while (h - top > 3 || w - left > 3) {
      const row = h - top > 3 && (w - left <= 3 || h - top > w - left || !columnsFirst);
      const line = row ? Array.from({ length: w - left }, (_, i) => top * w + left + i) : Array.from({ length: h - top }, (_, i) => (top + i) * w + left);
      line.forEach((place, i) => {
        if (i >= line.length - 2) return;
        go(bring(level, cells, [[place, place]], fixed));
        fixed.add(place);
      });
      const pair = line.slice(-2); // the last two of a line only fit in together
      go(bring(level, cells, pair.map((p) => [p, p]), fixed));
      for (const p of pair) fixed.add(p);
      if (row) top++; else left++;
    }
    go(finishOff(level, cells, fixed));
    return route;
  }

  /** Taps, one tile at a time, that sort everything; the shorter one of two ways. */
  function solve(level, cells) {
    if (isDone(cells)) return [];
    const a = attempt(level, cells, false);
    const b = attempt(level, cells, true);
    return a.length <= b.length ? a : b;
  }

  return { CURVE, createLevel, isSolvable, isDone, slide, solve };
});
