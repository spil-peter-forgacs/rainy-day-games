/*
 * Rules of Rain Barrel, a falling blocks game, without any drawing.
 *
 * The barrel is a flat array of COLS x ROWS cells, row by row from the top: 0 is empty,
 * WATER is a gap filled by rain, anything else is the kind of block + 1. Rows above the rim
 * count as empty, so a piece may stick out while it still moves.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 9;
  const ROWS = 16;
  const WATER = 99;
  const FULL = 8; // rows that fill the cloud
  const LOCK = 0.45; // seconds a piece may still slide when it has landed
  const MODES = ['Drizzle', 'Shower', 'Downpour'];

  // Pieces of two to five blocks, each as rows of text. They turn inside their own square.
  const KINDS = [
    ['##', '..'],
    ['...', '###', '...'],
    ['#.', '##'],
    ['##', '##'],
    ['.#.', '###', '...'],
    ['#..', '###', '...'],
    ['..#', '###', '...'],
    ['.##', '##.', '...'],
    ['##.', '.##', '...'],
    ['....', '####', '....', '....'],
    ['.#.', '###', '.#.'],
  ];
  const WEIGHTS = [5, 8, 8, 10, 12, 11, 11, 9, 9, 10, 3];

  const turnRight = (rows) => rows.map((_, y) => [...rows].map((__, x) => rows[rows.length - 1 - x][y]).join(''));
  /** SHAPES[kind][turn] is a list of [x, y]. */
  const SHAPES = KINDS.map((rows) => {
    const turns = [];
    let now = rows;
    for (let t = 0; t < 4; t++) {
      turns.push(now.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? [x, y] : null)).filter(Boolean)));
      now = turnRight(now);
    }
    return turns;
  });

  /** Mulberry32: returns [number from 0 to 1, next seed]. */
  function roll(seed) {
    const next = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(next ^ (next >>> 15), 1 | next);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
  }

  /** Draws the next kind. The last two kinds come back less often. */
  function draw(state) {
    for (let tries = 0; ; tries++) {
      const [value, seed] = roll(state.seed);
      state.seed = seed;
      let left = value * WEIGHTS.reduce((a, b) => a + b);
      const kind = WEIGHTS.findIndex((w) => (left -= w) < 0);
      if (tries > 2 || !state.next.slice(-2).includes(kind)) return kind;
    }
  }

  function newGame(mode, seed) {
    const state = {
      mode, seed: seed | 0, cells: new Array(COLS * ROWS).fill(0), next: [], piece: null,
      score: 0, rows: 0, cloud: 0, streak: 0, fall: 0, rest: 0, slides: 0, over: false,
    };
    while (state.next.length < 3) state.next.push(draw(state));
    enter(state);
    return state;
  }

  const blocks = ({ kind, turn, x, y }) => SHAPES[kind][turn].map(([a, b]) => [x + a, y + b]);

  function fits({ cells }, piece) {
    return blocks(piece).every(([x, y]) => x >= 0 && x < COLS && y < ROWS && (y < 0 || !cells[y * COLS + x]));
  }

  function enter(state) {
    const kind = state.next.shift();
    state.next.push(draw(state));
    const top = Math.max(...SHAPES[kind][0].map(([, y]) => y));
    const size = KINDS[kind][0].length;
    state.piece = { kind, turn: 0, x: Math.floor((COLS - size) / 2), y: -top };
    state.fall = 0;
    state.rest = 0;
    state.slides = 0;
    if (!fits(state, state.piece)) { state.over = true; state.piece = null; }
  }

  /** Levels go up every eight rows; the mode sets where they start. */
  const speedOf = (state) => 1 + state.mode * 4 + Math.floor(state.rows / 8);
  /** Seconds a piece takes for one row. */
  const pace = (state) => Math.max(0.07, 0.85 * 0.84 ** (speedOf(state) - 1));

  function tryPiece(state, change) {
    if (!state.piece) return false;
    const next = { ...state.piece, ...change };
    if (!fits(state, next)) return false;
    state.piece = next;
    if (state.rest > 0 && state.slides < 12) { state.rest = 0; state.slides++; } // moving gives a little more time
    return true;
  }

  const move = (state, dx) => tryPiece(state, { x: state.piece ? state.piece.x + dx : 0 });

  /** Turns the piece, stepping aside when a wall or block is in the way. */
  function turn(state, way = 1) {
    if (!state.piece) return false;
    const { x, y, turn: now } = state.piece;
    return [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, 1]]
      .some(([dx, dy]) => tryPiece(state, { turn: (now + way + 4) % 4, x: x + dx, y: y + dy }));
  }

  /** Where the piece would land. */
  function landing(state) {
    const piece = { ...state.piece };
    while (fits(state, { ...piece, y: piece.y + 1 })) piece.y++;
    return piece;
  }

  /** One row down. Returns false when the piece stands on something. */
  function down(state) {
    if (!state.piece || !fits(state, { ...state.piece, y: state.piece.y + 1 })) return false;
    state.piece.y++;
    state.fall = 0;
    state.rest = 0;
    return true;
  }

  function drop(state, events) {
    if (!state.piece) return;
    const goal = landing(state);
    state.score += (goal.y - state.piece.y) * 2;
    state.piece = goal;
    settle(state, events, true);
  }

  /** The piece becomes part of the pile. */
  function settle(state, events, hard = false) {
    const { kind } = state.piece;
    const placed = blocks(state.piece);
    events.push({ type: 'settle', cells: placed, hard });
    state.piece = null;
    if (placed.some(([, y]) => y < 0)) { state.over = true; events.push({ type: 'over' }); return; }
    for (const [x, y] of placed) state.cells[y * COLS + x] = kind + 1;
    clear(state, events);
    enter(state);
    if (state.over) events.push({ type: 'over' });
  }

  /** Takes full rows away. */
  function clear(state, events, byRain = false) {
    const full = [];
    for (let y = 0; y < ROWS; y++) if (state.cells.slice(y * COLS, (y + 1) * COLS).every(Boolean)) full.push(y);
    if (!full.length) { if (!byRain) state.streak = 0; return 0; }
    const gone = full.map((y) => ({ y, cells: state.cells.slice(y * COLS, (y + 1) * COLS) }));
    for (const y of full) {
      state.cells.splice(y * COLS, COLS);
      state.cells.unshift(...new Array(COLS).fill(0));
    }
    const speed = speedOf(state);
    const points = [0, 100, 300, 500, 800, 1200][Math.min(5, full.length)] * speed + state.streak * 50 * speed;
    state.score += byRain ? Math.round(points / 2) : points;
    state.rows += full.length;
    if (!byRain) {
      state.streak++;
      state.cloud = Math.min(FULL, state.cloud + full.length);
    }
    events.push({ type: 'rows', gone, streak: state.streak, points, faster: speedOf(state) > speed, byRain });
    return full.length;
  }

  const canRain = (state) => !state.over && state.cloud >= FULL && state.cells.some(Boolean);

  /**
   * The cloud bursts: water runs into the gaps of the three lowest rows and completes them.
   * Returns the cells that got wet.
   */
  function rain(state, events) {
    if (!canRain(state)) return null;
    state.cloud = 0;
    const wet = [];
    for (let y = ROWS - 1; y >= ROWS - 3; y--) {
      const row = state.cells.slice(y * COLS, (y + 1) * COLS);
      if (!row.some(Boolean)) break;
      row.forEach((c, x) => { if (!c) { state.cells[y * COLS + x] = WATER; wet.push([x, y]); } });
    }
    events.push({ type: 'rain', wet });
    clear(state, events, true);
    while (state.piece && !fits(state, state.piece)) state.piece.y--; // the pile may have sunk onto it
    return wet;
  }

  /** Lets time pass. */
  function tick(state, dt, events) {
    if (state.over || !state.piece) return;
    if (!fits(state, { ...state.piece, y: state.piece.y + 1 })) {
      state.rest += dt;
      if (state.rest >= LOCK) settle(state, events);
      return;
    }
    state.fall += dt;
    const each = pace(state);
    while (state.fall >= each && state.piece) {
      state.fall -= each;
      state.piece.y++;
      if (!fits(state, { ...state.piece, y: state.piece.y + 1 })) { state.fall = 0; break; }
    }
  }

  /* ---------- Computer player ---------- */

  /** Best way to place the piece: { turn, x }. Likes low, flat piles without holes. */
  function bestPlace(state) {
    let best = null;
    for (let t = 0; t < 4; t++) {
      for (let x = -2; x < COLS; x++) {
        const start = { ...state.piece, turn: t, x };
        if (!fits(state, start)) continue;
        const goal = landing({ ...state, piece: start });
        const cells = state.cells.slice();
        let out = false;
        for (const [a, b] of blocks(goal)) if (b < 0) out = true; else cells[b * COLS + a] = 1;
        let full = 0;
        for (let y = 0; y < ROWS; y++) if (cells.slice(y * COLS, (y + 1) * COLS).every(Boolean)) full++;
        let holes = 0;
        let bumps = 0;
        let total = 0;
        let last = null;
        for (let c = 0; c < COLS; c++) {
          let top = 0;
          while (top < ROWS && !cells[top * COLS + c]) top++;
          for (let y = top; y < ROWS; y++) if (!cells[y * COLS + c]) holes++;
          const height = ROWS - top;
          total += height;
          if (last !== null) bumps += Math.abs(height - last);
          last = height;
        }
        const value = full * 7.6 - holes * 7.5 - bumps * 1.85 - total * 0.51 * 1.4 - (out ? 1000 : 0);
        if (!best || value > best.value) best = { value, turn: t, x };
      }
    }
    return best;
  }

  return { COLS, ROWS, WATER, FULL, MODES, KINDS, SHAPES, newGame, blocks, fits, move, turn, landing, down, drop, tick, rain, canRain, speedOf, pace, bestPlace };
});
