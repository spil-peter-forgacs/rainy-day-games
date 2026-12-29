/*
 * Puddle Blocks rules, level generator and solver. No DOM access, so it also runs in Node.
 *
 * A board is an array of columns; a column is an array of colour indexes, bottom first.
 * Blocks fall and empty columns close up simply because nothing is stored for the gaps.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_COLORS = 6;

  /** All cells [x, y] connected to this one with the same colour. */
  function groupAt(board, x, y) {
    const color = board[x] && board[x][y];
    if (color === undefined) return [];
    const seen = new Set([x * 64 + y]);
    const cells = [[x, y]];
    for (let i = 0; i < cells.length; i++) {
      const [cx, cy] = cells[i];
      for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
        if (!board[nx] || board[nx][ny] !== color || seen.has(nx * 64 + ny)) continue;
        seen.add(nx * 64 + ny);
        cells.push([nx, ny]);
      }
    }
    return cells;
  }

  /** The board without these cells. The original is left untouched. */
  function remove(board, cells) {
    const gone = new Set(cells.map(([x, y]) => x * 64 + y));
    return board.map((col, x) => col.filter((_, y) => !gone.has(x * 64 + y))).filter((col) => col.length);
  }

  /** Taps the block at x, y. Single blocks cannot be removed: returns null. */
  function tap(board, x, y) {
    const cells = groupAt(board, x, y);
    return cells.length < 2 ? null : remove(board, cells);
  }

  /** Every connected group, single blocks included. */
  function allGroups(board) {
    const seen = new Set();
    const groups = [];
    board.forEach((col, x) => col.forEach((_, y) => {
      if (seen.has(x * 64 + y)) return;
      const cells = groupAt(board, x, y);
      for (const [cx, cy] of cells) seen.add(cx * 64 + cy);
      groups.push(cells);
    }));
    return groups;
  }

  const hasMoves = (board) => allGroups(board).some((cells) => cells.length > 1);
  const countBlocks = (board) => board.reduce((n, col) => n + col.length, 0);

  /** A colour with one block left can never be cleared. */
  function isHopeless(board) {
    const count = new Array(MAX_COLORS).fill(0);
    for (const col of board) for (const c of col) count[c]++;
    return count.includes(1);
  }

  /**
   * Looks for a short way to clear the board (beam search: keeps the `width` most promising
   * boards after each tap). Call run(ms) until it returns true. `route` is then a list of
   * taps [x, y] that clears the board, or null if none was found, which is no proof that
   * there is none.
   */
  function findRoute(start, width) {
    let beam = [{ board: start, groups: allGroups(start), parent: null, move: null }];
    let next = new Map();
    let at = 0;
    const search = { done: !start.length, route: start.length ? null : [], run };

    function run(ms = Infinity) {
      const end = Date.now() + ms;
      while (!search.done) {
        if (at === beam.length) {
          beam = [...next.values()].sort((a, b) => a.groups.length - b.groups.length).slice(0, width);
          next = new Map();
          at = 0;
          if (!beam.length) { search.done = true; break; }
        }
        const node = beam[at++];
        for (const cells of node.groups) {
          if (cells.length < 2) continue;
          const board = remove(node.board, cells);
          if (!board.length) {
            const route = [cells[0]];
            for (let n = node; n.move; n = n.parent) route.unshift(n.move);
            search.route = route;
            search.done = true;
            break;
          }
          const key = board.map((col) => col.join('')).join();
          if (next.has(key) || isHopeless(board)) continue;
          next.set(key, { board, groups: allGroups(board), parent: node, move: cells[0] });
        }
        if (Date.now() >= end) break;
      }
      return search.done;
    }
    return search;
  }

  /* ---------- Levels ---------- */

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

  // [first level, columns, rows, colours]
  const CURVE = [
    [1, 4, 5, 2], [2, 5, 6, 3], [4, 6, 7, 3], [7, 7, 8, 3], [10, 7, 8, 4], [15, 8, 9, 4],
    [22, 8, 10, 4], [30, 8, 10, 5], [45, 9, 11, 5], [70, 9, 12, 5], [100, 9, 12, 6],
  ];

  function shapeOf(level) {
    let shape = CURVE[0];
    for (const row of CURVE) if (level >= row[0]) shape = row;
    return { cols: shape[1], rows: shape[2], colors: shape[3] };
  }

  // Blocks added per step: [columns, rows]
  const PIECES = [[1, 2], [2, 1], [1, 3], [3, 1], [2, 2], [1, 2], [2, 1], [1, 4], [4, 1]];

  /**
   * Plays the level backwards: starts empty and keeps pushing in groups that a single tap
   * takes out again, until the rectangle is full. Undoing those steps clears the board.
   */
  function grow({ cols, rows, colors }, random) {
    const pick = (n) => Math.floor(random() * n);
    let board = [];
    const route = [];
    const total = cols * rows;
    for (let misses = 0; countBlocks(board) < total;) {
      if (++misses > 400) return null;
      const [w, h] = PIECES[pick(PIECES.length)];
      const grown = board.map((col) => col.slice());
      let x;
      let y = 0;
      if (board.length < cols && (board.length === 0 || random() < 0.3)) {
        if (w > 1 || h > rows) continue;
        x = pick(board.length + 1);
        grown.splice(x, 0, []);
      } else {
        if (w > board.length) continue;
        x = pick(board.length - w + 1);
        const heights = board.slice(x, x + w).map((col) => col.length);
        if (Math.max(...heights) + h > rows) continue;
        y = pick(Math.min(...heights) + 1);
      }
      const color = pick(colors);
      for (let i = x; i < x + w; i++) grown[i].splice(y, 0, ...Array(h).fill(color));
      // Touching a block of the same colour would make one tap take out more than this.
      if (groupAt(grown, x, y).length !== w * h) continue;
      board = grown;
      route.unshift([x, y]);
      misses = 0;
    }
    return { board, route };
  }

  /** Same level number, same board, on every device. `route` is one way to clear it. */
  function createLevel(level) {
    const shape = shapeOf(level);
    for (let attempt = 0; ; attempt++) {
      const made = grow(shape, rng(level * 7919 + attempt * 104729));
      if (made && new Set(made.board.flat()).size === shape.colors) return made;
    }
  }

  return {
    MAX_COLORS, groupAt, remove, tap, allGroups, hasMoves, countBlocks, isHopeless, findRoute,
    shapeOf, createLevel,
  };
});
