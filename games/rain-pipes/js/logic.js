/*
 * Rain Pipes rules and level generator. No DOM access, so it also runs in Node.
 *
 * The garden is a flat array, row by row. A pipe is a set of openings, one bit per side:
 * 1 up, 2 right, 4 down, 8 left. A tap turns a pipe a quarter clockwise.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;
  const SIDES = [UP, RIGHT, DOWN, LEFT];
  const turn = (pipe, times = 1) => ((pipe << (times & 3)) | (pipe >> (4 - (times & 3)))) & 15;
  const opposite = (side) => turn(side, 2);
  const openings = (pipe) => SIDES.filter((side) => pipe & side).length;

  /** The cell next to this one, or -1 outside the garden. */
  function neighbour(cols, rows, at, side) {
    const x = at % cols;
    const y = Math.floor(at / cols);
    if (side === UP) return y > 0 ? at - cols : -1;
    if (side === DOWN) return y < rows - 1 ? at + cols : -1;
    if (side === LEFT) return x > 0 ? at - 1 : -1;
    return x < cols - 1 ? at + 1 : -1;
  }

  /**
   * Lets the water run. Returns for every pipe how far it is from the source and through
   * which side the water comes in (0 at the source), or null where it stays dry.
   */
  function flow({ cols, rows, source }, pipes) {
    const water = new Array(pipes.length).fill(null);
    water[source] = { distance: 0, from: 0 };
    const queue = [source];
    for (const at of queue) {
      for (const side of SIDES) {
        if (!(pipes[at] & side)) continue;
        const next = neighbour(cols, rows, at, side);
        if (next < 0 || water[next] || !(pipes[next] & opposite(side))) continue;
        water[next] = { distance: water[at].distance + 1, from: opposite(side) };
        queue.push(next);
      }
    }
    return water;
  }

  // The pipes form a tree, so once water is everywhere no opening is left to leak.
  const isSolved = (level, pipes) => flow(level, pipes).every(Boolean);

  /** Taps this pipe needs to look like the solution. */
  function tapsNeeded(pipe, target) {
    let n = 0;
    while (turn(pipe, n) !== target) n++;
    return n;
  }

  /* ---------- Generator ---------- */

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

  /** Grows a random tree that visits every cell, with at most three openings per pipe. */
  function grow(cols, rows, source, random) {
    const pipes = new Array(cols * rows).fill(0);
    const active = [source];
    const seen = new Set(active);
    while (active.length) {
      // Mostly carrying on from the newest pipe gives long, winding runs.
      const i = random() < 0.6 ? active.length - 1 : Math.floor(random() * active.length);
      const at = active[i];
      const options = openings(pipes[at]) > 2 ? [] : SIDES.filter((side) => {
        const next = neighbour(cols, rows, at, side);
        return next >= 0 && !seen.has(next);
      });
      if (!options.length) { active.splice(i, 1); continue; }
      const side = options[Math.floor(random() * options.length)];
      const next = neighbour(cols, rows, at, side);
      pipes[at] |= side;
      pipes[next] |= opposite(side);
      seen.add(next);
      active.push(next);
    }
    return seen.size === pipes.length ? pipes : null;
  }

  /** Counts the solutions, stopping at `limit`. Gives up with -1 after too many guesses. */
  function countSolutions(level, pipes, limit = 2) {
    const { cols, rows } = level;
    let found = 0;
    let guesses = 0;

    // Drops the positions that cannot match any position of a neighbour, until nothing changes.
    function narrow(choices, start) {
      const queue = start.slice();
      while (queue.length) {
        const at = queue.pop();
        for (const side of SIDES) {
          const next = neighbour(cols, rows, at, side);
          const open = choices[at].some((p) => p & side);
          const shut = choices[at].some((p) => !(p & side));
          if (next < 0) {
            if (!open) continue;
            choices[at] = choices[at].filter((p) => !(p & side));
            if (!choices[at].length) return false;
            queue.push(at);
            continue;
          }
          if (open && shut) continue;
          const back = opposite(side);
          const kept = choices[next].filter((p) => !!(p & back) === open);
          if (!kept.length) return false;
          if (kept.length < choices[next].length) { choices[next] = kept; queue.push(next); }
        }
      }
      return true;
    }

    function search(choices, start) {
      if (found >= limit || guesses < 0) return;
      if (!narrow(choices, start)) return;
      let at = -1;
      choices.forEach((c, i) => { if (c.length > 1 && (at < 0 || c.length < choices[at].length)) at = i; });
      if (at < 0) {
        if (isSolved(level, choices.map((c) => c[0]))) found++;
        return;
      }
      if (++guesses > 400) { guesses = -1; return; }
      for (const pipe of choices[at]) {
        const next = choices.slice();
        next[at] = [pipe];
        search(next, [at]);
      }
    }

    search(pipes.map((pipe) => [...new Set([0, 1, 2, 3].map((n) => turn(pipe, n)))]), pipes.map((_, i) => i));
    return guesses < 0 ? -1 : found;
  }

  // [first level, columns, rows]
  const CURVE = [
    [1, 3, 1], [2, 3, 2], [3, 3, 3], [5, 3, 4], [6, 4, 4], [8, 4, 5], [10, 5, 6], [12, 5, 7], [18, 6, 8], [28, 6, 9], [40, 7, 9], [60, 7, 10], [90, 8, 11],
  ];

  // The first gardens are nearly done: only so many pipes are turned the wrong way.
  const WRONG = [0, 2, 3, 3, 5];

  function shapeOf(level) {
    let shape = CURVE[0];
    for (const row of CURVE) if (level >= row[0]) shape = row;
    return { cols: shape[1], rows: shape[2] };
  }

  /**
   * Same level number, same garden, on every device. There is exactly one solution, so
   * `fewest` really is the smallest number of taps.
   */
  function createLevel(level) {
    const { cols, rows } = shapeOf(level);
    for (let attempt = 0; ; attempt++) {
      const random = rng(level * 7919 + attempt * 104729);
      const source = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
      const solution = grow(cols, rows, source, random);
      if (!solution || openings(solution[source]) < 2) continue;
      const garden = { cols, rows, source };
      if (countSolutions(garden, solution) !== 1) continue;
      const wrong = WRONG[level] && new Set(solution.map((_, i) => [random(), i]).sort((a, b) => a[0] - b[0]).slice(0, WRONG[level]).map((e) => e[1]));
      const pipes = solution.map((pipe, i) => (wrong ? turn(pipe, wrong.has(i) ? 1 + Math.floor(random() * 3) : 0) : turn(pipe, Math.floor(random() * 4))));
      const fewest = pipes.reduce((n, pipe, i) => n + tapsNeeded(pipe, solution[i]), 0);
      if (wrong ? pipes.filter((pipe, i) => pipe !== solution[i]).length < WRONG[level] : fewest < pipes.length * 0.7) continue;
      return { ...garden, pipes, solution, fewest };
    }
  }

  return {
    SIDES, turn, opposite, openings, neighbour, flow, isSolved, tapsNeeded, countSolutions, shapeOf, createLevel,
  };
});
