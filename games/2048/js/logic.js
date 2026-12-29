/*
 * 2048 rules and hint. No DOM access, so it also runs in Node.
 *
 * A board is a flat array, row by row from the top. A cell holds the power of two on the
 * tile (1 for 2, 2 for 4, 11 for 2048) or 0 when it is empty.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DIRECTIONS = ['left', 'right', 'up', 'down'];
  const GOAL = 11; // the 2048 tile

  /** Cell indexes of every row or column, starting at the side the tiles move to. */
  function lines(cols, rows, direction) {
    const sideways = direction === 'left' || direction === 'right';
    const result = [];
    for (let a = 0; a < (sideways ? rows : cols); a++) {
      const line = [];
      for (let b = 0; b < (sideways ? cols : rows); b++) line.push(sideways ? a * cols + b : b * cols + a);
      if (direction === 'right' || direction === 'down') line.reverse();
      result.push(line);
    }
    return result;
  }

  /**
   * Slides all tiles. Returns null when nothing can move, otherwise the new cells, the
   * points gained, every slide as [from, to] and the cells where two tiles merged.
   */
  function move({ cells, cols, rows }, direction) {
    const next = new Array(cells.length).fill(0);
    const slides = [];
    const merged = [];
    let gained = 0;
    let changed = false;
    for (const line of lines(cols, rows, direction)) {
      let at = -1; // position in the line of the last tile placed
      let open = false; // whether that tile may still merge
      for (let i = 0; i < line.length; i++) {
        const value = cells[line[i]];
        if (!value) continue;
        if (open && next[line[at]] === value) {
          next[line[at]] = value + 1;
          gained += 2 ** (value + 1);
          merged.push(line[at]);
          open = false; // a tile merges only once per move
        } else {
          at++;
          next[line[at]] = value;
          open = true;
        }
        if (at !== i) changed = true;
        slides.push([line[i], line[at]]);
      }
    }
    return changed ? { cells: next, gained, slides, merged } : null;
  }

  const canMove = (board) => DIRECTIONS.some((direction) => move(board, direction));

  function random(seed) {
    let t = (seed + 0x6d2b79f5) >>> 0;
    const next = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
  }

  /**
   * Adds a 2 (or a 4, one time in ten) to an empty cell. The seed decides where, so undoing
   * and repeating a move gives the same tile again.
   */
  function spawn(cells, seed) {
    const empty = [];
    cells.forEach((value, i) => { if (!value) empty.push(i); });
    const [a, seed2] = random(seed);
    const [b, seed3] = random(seed2);
    const at = empty[Math.floor(a * empty.length)];
    const next = cells.slice();
    next[at] = b < 0.1 ? 2 : 1;
    return { cells: next, at, seed: seed3 };
  }

  function newGame(cols, rows, seed) {
    const first = spawn(new Array(cols * rows).fill(0), seed);
    const second = spawn(first.cells, first.seed);
    return { cols, rows, cells: second.cells, seed: second.seed, score: 0 };
  }

  /**
   * Suggests a move by playing many short random games after each option and comparing the
   * average points. It does not know which tile really comes next.
   */
  function suggest({ cells, cols, rows }, ms = 120, depth = 40) {
    const options = DIRECTIONS.map((direction) => ({ direction, first: move({ cells, cols, rows }, direction), sum: 0 }))
      .filter((option) => option.first);
    if (options.length < 2) return options.length ? options[0].direction : null;
    const end = Date.now() + ms;
    let rounds = 0;
    do {
      for (const option of options) {
        let score = option.first.gained;
        let board = spawn(option.first.cells, Math.floor(Math.random() * 2 ** 32)).cells;
        for (let i = 0; i < depth; i++) {
          const offset = Math.floor(Math.random() * 4);
          let step = null;
          for (let d = 0; d < 4 && !step; d++) step = move({ cells: board, cols, rows }, DIRECTIONS[(d + offset) % 4]);
          if (!step) { score -= 200; break; }
          score += step.gained;
          board = spawn(step.cells, Math.floor(Math.random() * 2 ** 32)).cells;
        }
        option.sum += score;
      }
      rounds++;
    } while (rounds < 4 || Date.now() < end);
    return options.reduce((best, option) => (option.sum > best.sum ? option : best)).direction;
  }

  return { DIRECTIONS, GOAL, move, canMove, spawn, newGame, suggest };
});
