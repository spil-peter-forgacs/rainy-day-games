/*
 * Rules of Marble Maze 3D, without any drawing. The board has cols x rows cells of size 1, walls stand on the lines between
 * them. x goes right, y goes down the board. The tilt pushes the marble, walls stop it, holes swallow it, and it comes
 * back where it last crossed a ring. A robot with careful hands has finished every level.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STEP = 1 / 120;
  const R = 0.21; // the marble
  const HOLE = 0.29;
  const WALL = 0.055; // half as thick as a wall
  const PUSH = 7.5; // how fast it gets faster at full tilt
  const DRAG = 0.55;
  const BOUNCE = 0.32;
  const LEAN = 6; // how quickly the board follows the hand

  function rng(seed) {
    let s = seed | 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const sizeOf = (level) => { const k = Math.min(8, Math.floor((level + 1) / 4)); return [Math.min(8, 4 + Math.ceil(k / 2)), Math.min(10, 5 + Math.floor(k * 0.7))]; };

  function makeLevel(level, seed) {
    const random = rng(level * 6151 + seed * 92821);
    const [cols, rows] = sizeOf(level);
    const N = cols * rows;
    const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const open = Array.from({ length: N }, () => [false, false, false, false]);
    const beside = (c, d) => { const [x, y] = [(c % cols) + DIRS[d][0], Math.floor(c / cols) + DIRS[d][1]]; return x < 0 || y < 0 || x >= cols || y >= rows ? -1 : y * cols + x; };
    const join = (c, d) => { open[c][d] = true; open[beside(c, d)][(d + 2) % 4] = true; };
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length) {
      const c = stack[stack.length - 1];
      const ways = [0, 1, 2, 3].filter((d) => beside(c, d) >= 0 && !seen.has(beside(c, d)));
      if (!ways.length) { stack.pop(); continue; }
      const d = ways[Math.floor(random() * ways.length)];
      join(c, d);
      seen.add(beside(c, d));
      stack.push(beside(c, d));
    }
    // A few walls less, so that there is more than one way.
    for (let i = 0; i < N * 0.09; i++) { const c = Math.floor(random() * N); const d = Math.floor(random() * 4); if (beside(c, d) >= 0) join(c, d); }
    const far = new Array(N).fill(-1);
    far[0] = 0;
    const from = new Array(N).fill(-1);
    const list = [0];
    for (const c of list) for (let d = 0; d < 4; d++) { const n = beside(c, d); if (open[c][d] && far[n] < 0) { far[n] = far[c] + 1; from[n] = c; list.push(n); } }
    const goal = list.reduce((a, b) => (far[b] + (b === N - 1 ? 2 : 0) > far[a] ? b : a));
    const path = [goal];
    while (path[0] !== 0) path.unshift(from[path[0]]);
    const middle = (c) => [(c % cols) + 0.5, Math.floor(c / cols) + 0.5];
    // Holes: in dead ends, and beside the way where a wall is on the other side.
    const holes = [];
    const want = level < 2 ? 0 : Math.min(Math.round(N * 0.2), 1 + Math.floor(level * 0.7));
    const cells = Array.from({ length: N }, (_, c) => c).filter((c) => c && c !== goal && far[c] > 1);
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    for (const c of cells) {
      if (holes.length >= want) break;
      const [x, y] = middle(c);
      const ways = open[c].filter(Boolean).length;
      if (ways === 1) { holes.push([x, y]); continue; }
      const walls = [0, 1, 2, 3].filter((d) => !open[c][d]);
      if (!walls.length || holes.some(([a, b]) => Math.hypot(a - x, b - y) < 1.3)) continue;
      const d = walls[Math.floor(random() * walls.length)];
      const off = 0.27 + random() * 0.04;
      holes.push([x + DIRS[d][0] * off, y + DIRS[d][1] * off]);
    }
    const rings = path.length > 11 ? path.filter((_, i) => i && i < path.length - 3 && i % 8 === 0).filter((c) => !holes.some(([x, y]) => Math.hypot(x - middle(c)[0], y - middle(c)[1]) < 0.5)).map(middle) : [];
    const walls = [];
    for (let y = 0; y <= rows; y++) { let a = -1; for (let x = 0; x <= cols; x++) { const w = x < cols && (y === 0 || y === rows || !open[y * cols + x][0]); if (w && a < 0) a = x; if (!w && a >= 0) { walls.push([a, y, x, y]); a = -1; } } }
    for (let x = 0; x <= cols; x++) { let a = -1; for (let y = 0; y <= rows; y++) { const w = y < rows && (x === 0 || x === cols || !open[y * cols + x][3]); if (w && a < 0) a = y; if (!w && a >= 0) { walls.push([x, a, x, y]); a = -1; } } }
    return { level, cols, rows, walls, holes, rings, start: middle(0), goal: middle(goal), path };
  }

  const newGame = (maze) => ({ x: maze.start[0], y: maze.start[1], vx: 0, vy: 0, lx: 0, ly: 0, clock: 0, falls: 0, back: maze.start.slice(), ring: -1, sink: 0, into: null, over: false });
  /** One step; `hand` is the wished tilt, both from -1 to 1. */
  function step(maze, s, hand, events = []) {
    if (s.over) return;
    s.clock += STEP;
    s.lx += (hand[0] - s.lx) * LEAN * STEP;
    s.ly += (hand[1] - s.ly) * LEAN * STEP;
    if (s.into) { // on its way down
      s.sink += STEP * 2.4;
      s.x += (s.into[0] - s.x) * 14 * STEP;
      s.y += (s.into[1] - s.y) * 14 * STEP;
      if (s.sink >= 1) { [s.x, s.y] = s.back; s.vx = s.vy = 0; s.sink = 0; s.into = null; events.push({ type: 'back' }); }
      return;
    }
    s.vx += (PUSH * s.lx - DRAG * s.vx) * STEP;
    s.vy += (PUSH * s.ly - DRAG * s.vy) * STEP;
    s.x += s.vx * STEP;
    s.y += s.vy * STEP;
    for (const [x1, y1, x2, y2] of maze.walls) {
      const px = Math.max(x1 - WALL, Math.min(x2 + WALL, s.x));
      const py = Math.max(y1 - WALL, Math.min(y2 + WALL, s.y));
      const [dx, dy] = [s.x - px, s.y - py];
      const d = Math.hypot(dx, dy);
      if (d >= R || !d) continue;
      const [nx, ny] = [dx / d, dy / d];
      s.x = px + nx * R;
      s.y = py + ny * R;
      const v = s.vx * nx + s.vy * ny;
      if (v < 0) { const b = v < -0.5 ? 1 + BOUNCE : 1; s.vx -= nx * v * b; s.vy -= ny * v * b; if (v < -0.6) events.push({ type: 'knock', hard: -v }); }
    }
    for (const h of maze.holes) if (Math.hypot(s.x - h[0], s.y - h[1]) < HOLE) { s.into = h; s.falls++; events.push({ type: 'fall' }); return; }
    maze.rings.forEach((r, i) => { if (i > s.ring && Math.hypot(s.x - r[0], s.y - r[1]) < 0.4) { s.ring = i; s.back = r.slice(); events.push({ type: 'ring', i }); } });
    if (Math.hypot(s.x - maze.goal[0], s.y - maze.goal[1]) < 0.26) { s.over = true; events.push({ type: 'won' }); }
  }

  /** Careful hands: from cell to cell, a little to the side where a hole is. */
  function hands(maze) {
    const way = maze.path.map((c) => {
      let [x, y] = [(c % maze.cols) + 0.5, Math.floor(c / maze.cols) + 0.5];
      for (const [a, b] of maze.holes) if (Math.hypot(a - x, b - y) < 0.6) { const [dx, dy] = [x - a, y - b]; if (Math.abs(dx) > Math.abs(dy)) x += Math.sign(dx) * 0.2; else y += Math.sign(dy) * 0.2; }
      return [x, y];
    });
    way[way.length - 1] = maze.goal;
    let i = 1;
    return (s) => {
      if (s.into) { i = 1; const n = way.findIndex(([x, y]) => Math.hypot(x - s.back[0], y - s.back[1]) < 0.4); if (n >= 0) i = n + 1; return [0, 0]; }
      while (i < way.length - 1 && Math.hypot(way[i][0] - s.x, way[i][1] - s.y) < 0.12) i++;
      const f = (at, v, goal) => Math.max(-1, Math.min(1, (goal - at) * 1.5 - v * 0.75));
      return [f(s.x, s.vx, way[i][0]), f(s.y, s.vy, way[i][1])];
    };
  }
  function robot(maze) {
    const s = newGame(maze);
    const hand = hands(maze);
    while (!s.over && s.clock < 240 && s.falls < 3) step(maze, s, hand(s));
    return s;
  }

  // Seeds of mazes where the robot never fell into a hole.
  const PICKS = '16 2 16 16 22 15 26 29 0 26 25 26 11 27 23 8 19 25 25 8 19 18 19 2 5 7 12 7 13 24 14 1 25 16 11 0 14 5 21 28 11 26 21 7 26 2 12 1 14 25 5 25 20 7 6 8 5 3 2 8'.split(' ').map(Number);
  function createLevel(level) {
    const n = level <= PICKS.length ? level : 21 + ((level - 21) % (PICKS.length - 20));
    return { ...makeLevel(n, PICKS[n - 1]), level };
  }

  return { STEP, R, HOLE, WALL, sizeOf, makeLevel, createLevel, newGame, step, hands, robot, PICKS };
});
