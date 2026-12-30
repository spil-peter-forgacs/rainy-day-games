/*
 * Sun Shower rules, level generator and solver. No DOM access, so it also runs in Node.
 *
 * The sky is a honeycomb, one unit per bubble: even rows hold COLS bubbles, odd rows one
 * less. A board is a flat array with COLS places per row, a colour number or NONE.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 9;
  const ROWS = 13; // a bubble in the last row ends the game
  const NONE = -1;
  const MAX_COLORS = 6;
  const ROW_HEIGHT = Math.sqrt(3) / 2;
  const TOUCH = 0.86; // bubbles stick when their centres are this close, so shots fit through gaps
  const SHOOTER = { x: COLS / 2, y: 0.5 + ROWS * ROW_HEIGHT + 0.75 };
  const FLATTEST = 0.16; // smallest angle above the horizon

  const inRow = (row) => (row % 2 ? COLS - 1 : COLS);
  const exists = (row, col) => row >= 0 && row < ROWS && col >= 0 && col < inRow(row);
  const centre = (cell) => {
    const row = Math.floor(cell / COLS);
    return [(cell % COLS) + (row % 2 ? 1 : 0.5), 0.5 + row * ROW_HEIGHT];
  };

  const NEIGHBOURS = Array.from({ length: COLS * ROWS }, (_, cell) => {
    const row = Math.floor(cell / COLS);
    const col = cell % COLS;
    if (!exists(row, col)) return [];
    const shift = row % 2 ? 0 : -1;
    return [[row, col - 1], [row, col + 1], [row - 1, col + shift], [row - 1, col + shift + 1],
      [row + 1, col + shift], [row + 1, col + shift + 1]]
      .filter(([r, c]) => exists(r, c)).map(([r, c]) => r * COLS + c);
  });

  /**
   * Follows a shot. `angle` is measured from straight up, to the right. Returns the corner
   * points of its path and the cell where it sticks.
   */
  function trace(board, angle) {
    let { x, y } = SHOOTER;
    let dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const path = [[x, y]];
    const reach = TOUCH * TOUCH;
    for (let bounce = 0; bounce < 12; bounce++) {
      // Distance to the wall and to the top, then see whether a bubble is in the way first.
      const wall = dx > 0 ? (COLS - 0.5 - x) / dx : dx < 0 ? (0.5 - x) / dx : Infinity;
      const ceiling = (0.5 - y) / dy;
      let stop = Math.min(wall, ceiling);
      let hit = false;
      for (let cell = 0; cell < board.length; cell++) {
        if (board[cell] === NONE) continue;
        const [bx, by] = CENTRES[cell];
        const along = (bx - x) * dx + (by - y) * dy;
        if (along <= 0) continue;
        const off = (bx - x) ** 2 + (by - y) ** 2 - along * along;
        if (off >= reach) continue;
        const at = Math.max(0, along - Math.sqrt(reach - off));
        if (at < stop) { stop = at; hit = true; }
      }
      x += dx * stop;
      y += dy * stop;
      path.push([x, y]);
      if (hit || stop === ceiling) return { path, cell: snap(board, x, y) };
      dx = -dx;
    }
    return { path, cell: snap(board, x, y) };
  }

  const CENTRES = NEIGHBOURS.map((_, cell) => centre(cell));

  function snap(board, x, y) {
    let best = -1;
    let nearest = Infinity;
    for (let cell = 0; cell < board.length; cell++) {
      if (board[cell] !== NONE || !NEIGHBOURS[cell].length) continue;
      if (cell >= COLS && !NEIGHBOURS[cell].some((n) => board[n] !== NONE)) continue;
      const d = (CENTRES[cell][0] - x) ** 2 + (CENTRES[cell][1] - y) ** 2;
      if (d < nearest) { nearest = d; best = cell; }
    }
    return best;
  }

  /** Bubbles of the same colour that touch each other, starting from one. */
  function groupAt(board, start) {
    const cells = [start];
    const seen = new Set(cells);
    for (const cell of cells) {
      for (const n of NEIGHBOURS[cell]) {
        if (board[n] === board[start] && !seen.has(n)) { seen.add(n); cells.push(n); }
      }
    }
    return cells;
  }

  /** Bubbles that no longer hang from the top. */
  function loose(board) {
    const held = [];
    const seen = new Set();
    for (let cell = 0; cell < COLS; cell++) if (board[cell] !== NONE) { held.push(cell); seen.add(cell); }
    for (const cell of held) {
      for (const n of NEIGHBOURS[cell]) if (board[n] !== NONE && !seen.has(n)) { seen.add(n); held.push(n); }
    }
    return board.reduce((cells, color, cell) => (color !== NONE && !seen.has(cell) ? cells.concat(cell) : cells), []);
  }

  /** Puts a bubble in a cell. Three or more of a colour pop, and what they held falls. */
  function land(board, cell, color) {
    const next = board.slice();
    next[cell] = color;
    const group = groupAt(next, cell);
    const popped = group.length >= 3 ? group : [];
    for (const c of popped) next[c] = NONE;
    const fallen = popped.length ? loose(next) : [];
    for (const c of fallen) next[c] = NONE;
    return { board: next, popped, fallen };
  }

  const count = (board) => board.reduce((n, color) => n + (color !== NONE), 0);
  const isTooLow = (board) => board.some((color, cell) => color !== NONE && cell >= (ROWS - 1) * COLS);

  /* ---------- Turns ---------- */

  function mix(a, b) {
    let t = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b)) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  /** The colour that comes after `turn` shots: always one that is still in the sky. */
  function draw(board, seed, turn) {
    const left = [...new Set(board)].filter((color) => color !== NONE).sort();
    return left.length ? left[mix(seed, turn) % left.length] : 0;
  }

  /** A turn is { board, now, next, turn, seed }: the sky and the two bubbles in hand. */
  function shoot(state, angle) {
    const { cell, path } = trace(state.board, angle);
    if (cell < 0) return null;
    const result = land(state.board, cell, state.now);
    return { state: after(state, result.board), cell, path, popped: result.popped, fallen: result.fallen };
  }

  function after(state, board) {
    const turn = state.turn + 1;
    // A colour that is gone from the sky would be useless, so it is exchanged.
    const now = board.includes(state.next) ? state.next : draw(board, state.seed, turn + 1000);
    return { board, now, next: draw(board, state.seed, turn + 1), turn, seed: state.seed };
  }

  const swap = (state) => ({ ...state, now: state.next, next: state.now });

  /* ---------- Levels ---------- */

  function rng(seed) {
    let n = 0;
    return () => mix(seed, 5000 + n++) / 4294967296;
  }

  // Each says whether a place in the sky is filled. h is the height in rows.
  const SHAPES = [
    () => true,
    (row, x, h) => Math.abs(x - 4.5) < 4.6 - (row / h) * 3.4, // funnel
    (row, x, h) => row < h - 2 || Math.sin(x * 2.1) > 0, // fringe
    (row, x, h) => (x - 4.5) ** 2 / 21 + (row / h) ** 2 < 1.02, // round cloud
    (row, x) => row === 0 || Math.floor((x + 0.4) / 1.5) % 2 === 0, // streaks of rain
    (row, x, h) => row < 2 || Math.abs(x - 4.5) > 1.3 + (row / h) * 1.2, // archway
    (row, x) => row < 1 || (row + Math.round(x)) % 4 !== 0, // lace
  ];

  // [first level, rows of bubbles, colours, fewest shots a level may take]
  const CURVE = [
    [1, 3, 3, 3], [2, 3, 3, 4], [4, 4, 3, 5], [7, 5, 4, 7], [12, 5, 4, 8], [18, 6, 4, 9], [25, 6, 5, 11],
    [35, 7, 5, 12], [50, 7, 5, 14], [70, 8, 5, 15], [90, 8, 6, 16],
  ];

  function shapeOf(level) {
    let shape = CURVE[0];
    for (const row of CURVE) if (level >= row[0]) shape = row;
    return { rows: shape[1], colors: shape[2], shots: shape[3] };
  }

  function makeSky(level, attempt) {
    const { rows, colors } = shapeOf(level);
    const seed = mix(level, 77 + attempt);
    const random = rng(seed);
    const filled = level === 1 ? SHAPES[0] : SHAPES[Math.floor(random() * SHAPES.length)];
    const palette = [...Array(MAX_COLORS).keys()].sort((a, b) => mix(seed, a) - mix(seed, b)).slice(0, colors);
    const board = new Array(COLS * ROWS).fill(NONE);
    for (let cell = 0; cell < rows * COLS; cell++) {
      const row = Math.floor(cell / COLS);
      if (!NEIGHBOURS[cell].length || !filled(row, CENTRES[cell][0], rows)) continue;
      // Often the colour of a neighbour, so there are clumps to aim for. The top row is more
      // mixed, because everything hangs from it.
      const near = NEIGHBOURS[cell].filter((n) => board[n] !== NONE);
      board[cell] = near.length && random() < (row ? 0.45 : 0.25) ? board[near[Math.floor(random() * near.length)]]
        : palette[Math.floor(random() * colors)];
    }
    for (const cell of loose(board)) board[cell] = NONE;
    return { board, now: draw(board, seed, 0), next: draw(board, seed, 1), turn: 0, seed };
  }

  /**
   * Same level number, same sky and same order of bubbles, on every device. `route` clears
   * it, and is at least as long as the level asks for.
   */
  function createLevel(level) {
    const { shots } = shapeOf(level);
    let best = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const start = makeSky(level, attempt);
      const search = findRoute(start, 2);
      search.run();
      if (!search.route) continue;
      if (search.route.length >= shots) return { start, route: search.route };
      if (!best || search.route.length > best.route.length) best = { start, route: search.route };
    }
    return best;
  }

  /* ---------- Solver ---------- */

  const AIMS = 121;
  const angleOf = (i, n = AIMS) => ((i / (n - 1)) * 2 - 1) * (Math.PI / 2 - FLATTEST);

  /** Every cell that can be reached, with the angle in the middle of the range that does it. */
  function targets(board) {
    const found = new Map();
    let from = 0;
    let last = -1;
    for (let i = 0; i <= AIMS; i++) {
      const cell = i < AIMS ? trace(board, angleOf(i)).cell : -2;
      if (cell === last) continue;
      const width = i - from;
      if (last >= 0 && (!found.has(last) || found.get(last).width < width)) {
        found.set(last, { angle: (angleOf(from) + angleOf(i - 1)) / 2, width });
      }
      from = i;
      last = cell;
    }
    // The middle of a range can still slip past; keep only aims that do what they promise.
    return [...found].filter(([cell, aim]) => trace(board, aim.angle).cell === cell)
      .map(([cell, aim]) => ({ cell, angle: aim.angle, width: aim.width }));
  }

  /** How far a sky is from empty: every separate clump costs something. */
  function difficulty(board) {
    const seen = new Set();
    let cost = 0;
    for (let cell = 0; cell < board.length; cell++) {
      if (board[cell] === NONE || seen.has(cell)) continue;
      const group = groupAt(board, cell);
      for (const c of group) seen.add(c);
      cost += group.length >= 2 ? 1 : 1.6;
    }
    return cost + count(board) * 0.05;
  }

  /**
   * Looks for a short way to clear the sky (beam search). Call run(ms) until it returns
   * true. `route` is then a list of { swap, angle } or null if nothing was found.
   */
  function findRoute(start, width = 10, maxTurns = 70) {
    let beam = [{ state: start, parent: null, move: null, cost: 0 }];
    let next = new Map();
    let at = 0;
    let turns = 0;
    const search = { done: !count(start.board), route: count(start.board) ? null : [], run };

    function run(ms = Infinity) {
      const end = Date.now() + ms;
      while (!search.done) {
        if (at === beam.length) {
          beam = [...next.values()].sort((a, b) => a.cost - b.cost).slice(0, width);
          next = new Map();
          at = 0;
          if (!beam.length || ++turns >= maxTurns) { search.done = true; break; }
        }
        const node = beam[at++];
        const aims = targets(node.state.board);
        for (const swapped of node.state.now === node.state.next ? [false] : [false, true]) {
          const state = swapped ? swap(node.state) : node.state;
          for (const aim of aims) {
            const { board } = land(state.board, aim.cell, state.now);
            if (isTooLow(board)) continue;
            const child = { state: after(state, board), parent: node, move: { swap: swapped, angle: aim.angle } };
            if (!count(board)) {
              search.route = [];
              for (let n = child; n.move; n = n.parent) search.route.unshift(n.move);
              search.done = true;
              return true;
            }
            const key = `${board.join('')}${child.state.now}${child.state.next}`;
            if (next.has(key)) continue;
            child.cost = difficulty(board) - (aim.width > 1 ? 0.2 : 0); // prefers shots that are easy to aim
            next.set(key, child);
          }
        }
        if (Date.now() >= end) break;
      }
      return search.done;
    }
    return search;
  }

  return {
    COLS, ROWS, NONE, ROW_HEIGHT, SHOOTER, FLATTEST, CENTRES, NEIGHBOURS, trace, groupAt, loose, land, count,
    isTooLow, shoot, swap, createLevel, shapeOf, targets, findRoute,
  };
});
