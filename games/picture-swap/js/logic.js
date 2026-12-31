/*
 * Rules of Picture Swap, without any drawing.
 *
 * A picture is cut into W x H square tiles. `at[place]` is the tile lying on a place and
 * `turn[place]` how many quarter turns it is from upright. Tile n belongs on place n.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // [first level, columns, rows]
  const CURVE = [[1, 3, 3], [2, 3, 4], [4, 4, 4], [6, 4, 5], [10, 4, 6], [14, 5, 6], [22, 5, 7], [34, 6, 7], [50, 6, 8], [80, 7, 8], [120, 7, 9]];
  const TURNS = 8; // from this level on some tiles are turned as well, in every other level

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createLevel(number) {
    const [, w, h] = CURVE.filter(([from]) => number >= from).pop();
    const random = rng(number * 6151 + 5);
    const size = w * h;
    const turned = number >= TURNS && number % 2 === 0;
    let at;
    do { // hardly any tile may lie right at the start
      at = Array.from({ length: size }, (_, i) => i);
      for (let i = size - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [at[i], at[j]] = [at[j], at[i]];
      }
    } while (at.filter((t, i) => t === i).length > size / 12);
    const turn = at.map(() => (turned && random() < 0.45 ? 1 + Math.floor(random() * 3) : 0));
    const start = { at, turn };
    return { number, w, h, turned, start, target: fewest(start) };
  }

  const isDone = ({ at, turn }) => at.every((t, i) => t === i && !turn[i]);
  const isRight = ({ at, turn }, place) => at[place] === place && !turn[place];

  function swap({ at, turn }, a, b) {
    const next = { at: at.slice(), turn: turn.slice() };
    [next.at[a], next.at[b]] = [at[b], at[a]];
    [next.turn[a], next.turn[b]] = [turn[b], turn[a]];
    return next;
  }

  /** A quarter turn clockwise. */
  function rotate({ at, turn }, place) {
    const next = turn.slice();
    next[place] = (turn[place] + 1) % 4;
    return { at, turn: next };
  }

  /** The proven minimum: every round of tiles that wait for each other saves one swap. */
  function fewest({ at, turn }) {
    const seen = new Set();
    let count = 0;
    at.forEach((_, i) => {
      if (seen.has(i)) return;
      for (let k = i; !seen.has(k); k = at[k]) { seen.add(k); count++; }
      count--;
    });
    return count + turn.reduce((sum, t) => sum + ((4 - t) % 4), 0);
  }

  /** A move of a shortest solution: { a, b } to swap or { a } to turn. */
  function best(state) {
    const { at, turn } = state;
    const lies = turn.findIndex((t, i) => t && at[i] === i);
    if (lies >= 0) return { a: lies };
    const wrong = at.findIndex((t, i) => t !== i);
    if (wrong >= 0) return { a: at.indexOf(wrong), b: wrong };
    return null;
  }

  /** Whether the tiles on two neighbouring places also belong side by side. */
  function fits({ at, turn }, w, a, b) {
    if (turn[a] || turn[b]) return false;
    if (b === a + 1) return at[b] === at[a] + 1 && at[b] % w !== 0;
    return at[b] === at[a] + w;
  }

  return { CURVE, createLevel, isDone, isRight, swap, rotate, fewest, best, fits, rng };
});
