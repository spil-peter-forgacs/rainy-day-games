/* Rows and columns that slide round: what leaves on one side comes back on the other. No drawing in here.
   A state is a list with the tile that lies on every place. A move is { line, by }: lines 0 to h - 1 are the rows,
   the ones after them the columns; `by` is how far it slides to the right or down. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./levels.js'));
  else root.Logic = factory(root.LEVELS);
})(typeof self !== 'undefined' ? self : this, function (LEVELS) {
  'use strict';

  const EXACT = 6; // up to here the shortest way is known for sure

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const longOf = (w, h, line) => (line < h ? w : h);
  /** The places of a line, from the left or from the top. */
  const placesOf = (w, h, line) => (line < h ? Array.from({ length: w }, (_, x) => line * w + x) : Array.from({ length: h }, (_, y) => y * w + line - h));

  function move(state, w, h, { line, by }) {
    const places = placesOf(w, h, line);
    const n = places.length;
    const next = state.slice();
    places.forEach((place, i) => { next[places[(((i + by) % n) + n) % n]] = state[place]; });
    return next;
  }
  const back = ({ line, by }) => ({ line, by: -by });
  const isDone = (state) => state.every((tile, place) => tile === place);
  const solved = (w, h) => Array.from({ length: w * h }, (_, i) => i);

  /** Puts a move in front of a way and joins what belongs together. */
  function before(way, first, w, h) {
    const n = longOf(w, h, first.line);
    const rows = first.line < h;
    // Moves along other lines of the same direction don't disturb each other.
    for (let i = 0; i < way.length && way[i].line < h === rows; i++) {
      if (way[i].line !== first.line) continue;
      const by = (((way[i].by + first.by) % n) + n) % n;
      const rest = way.slice();
      if (by) rest[i] = { line: first.line, by: by > n / 2 ? by - n : by }; else rest.splice(i, 1);
      return rest;
    }
    return [first, ...way];
  }

  /** How to mix: a list of moves that don't undo each other. */
  function mixOf(w, h, count, random) {
    const way = [];
    while (way.length < count) {
      const line = Math.floor(random() * (w + h));
      const n = longOf(w, h, line);
      const by = 1 + Math.floor(random() * (n - 1));
      const last = way.map((m) => m.line);
      let clash = false;
      for (let i = last.length - 1; i >= 0 && last[i] < h === line < h; i--) if (last[i] === line) clash = true;
      if (!clash) way.push({ line, by: by > n / 2 ? by - n : by });
    }
    return way;
  }

  /** The fewest moves to the finished picture, looked for from both ends; more than `most` gives null. */
  function distance(state, w, h, most = EXACT) {
    const moves = [];
    for (let line = 0; line < w + h; line++) for (let by = 1; by < longOf(w, h, line); by++) moves.push({ line, by });
    const key = (s) => String.fromCharCode(...s);
    const sides = [[state], [solved(w, h)]].map((edge) => ({ edge, seen: new Set(edge.map(key)) }));
    if (sides[1].seen.has(key(state))) return 0;
    for (let depth = 1; depth <= most; depth++) {
      const [near, far] = sides[0].edge.length <= sides[1].edge.length ? sides : [sides[1], sides[0]];
      const next = [];
      for (const s of near.edge) {
        for (const m of moves) {
          const t = move(s, w, h, m);
          const k = key(t);
          if (far.seen.has(k)) return depth;
          if (!near.seen.has(k)) { near.seen.add(k); next.push(t); }
        }
      }
      near.edge = next;
    }
    return null;
  }

  /** The way the caterpillar lies: through every place once. */
  function pathOf(w, h, seed) {
    const random = rng(seed * 31 + 7);
    // Starts as a snake and gets shuffled by turning round its ends.
    let path = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => y * w + (y % 2 ? w - 1 - x : x))).flat();
    for (let i = 0; i < 60; i++) {
      if (random() < 0.5) path.reverse();
      const end = path[path.length - 1];
      const [x, y] = [end % w, Math.floor(end / w)];
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < w && b < h).map(([a, b]) => b * w + a).filter((p) => p !== path[path.length - 2]);
      if (!near.length) continue;
      const at = path.indexOf(near[Math.floor(random() * near.length)]);
      path = path.slice(0, at + 1).concat(path.slice(at + 1).reverse());
    }
    return path;
  }

  function shapeOf(number) {
    if (number <= LEVELS.length) return LEVELS[number - 1];
    const i = number - LEVELS.length;
    const [w, h] = [[4, 5], [5, 5], [5, 6]][i % 3];
    return [w, h, 9 + (i % 5) + Math.min(8, Math.floor(i / 20)), number * 13];
  }

  function createLevel(number) {
    const [w, h, count, seed] = shapeOf(number);
    const mixed = mixOf(w, h, count, rng(seed));
    const start = mixed.reduce((state, m) => move(state, w, h, m), solved(w, h));
    return { number, w, h, start, path: pathOf(w, h, number), way: mixed.map(back).reverse(), target: count, exact: count <= EXACT };
  }

  return { createLevel, move, back, before, isDone, solved, distance, mixOf, pathOf, placesOf, longOf, rng, EXACT };
});
