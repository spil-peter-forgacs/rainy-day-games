/*
 * Rules of Wishing Well: blocks fall into a square well that one looks into from above. No drawing in here.
 * x goes right, z towards the player, y up; the well is n by n and `high` layers deep. `cells` holds the layers from the
 * bottom up, 0 is empty, else the kind of piece + 1. A layer without gaps turns into water and is gone.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LOCK = 0.55; // seconds a piece may still move when it has landed
  const MODES = [{ name: 'Little well', n: 4, high: 9, kinds: 8 }, { name: 'Big well', n: 5, high: 10, kinds: 9 }, { name: 'Knotty well', n: 5, high: 10, kinds: 12 }];
  // Every piece lives in a cube of `size` and turns inside it. The last ones are not flat.
  const KINDS = [
    { size: 1, weight: 3, cells: [[0, 0, 0]] },
    { size: 2, weight: 8, cells: [[0, 0, 0], [1, 0, 0]] },
    { size: 2, weight: 12, cells: [[0, 0, 0], [1, 0, 0], [0, 0, 1]] },
    { size: 3, weight: 10, cells: [[0, 1, 1], [1, 1, 1], [2, 1, 1]] },
    { size: 2, weight: 10, cells: [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1]] },
    { size: 3, weight: 9, cells: [[0, 1, 1], [1, 1, 1], [2, 1, 1], [1, 1, 2]] },
    { size: 3, weight: 9, cells: [[0, 1, 1], [1, 1, 1], [2, 1, 1], [2, 1, 2]] },
    { size: 3, weight: 7, cells: [[0, 1, 1], [1, 1, 1], [1, 1, 2], [2, 1, 2]] },
    { size: 2, weight: 7, cells: [[0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0]] },
    { size: 2, weight: 8, cells: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 1]] },
    { size: 2, weight: 8, cells: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]] },
    { size: 3, weight: 5, cells: [[0, 1, 1], [1, 1, 1], [2, 1, 1], [1, 2, 1]] },
  ];

  function roll(seed) {
    const next = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(next ^ (next >>> 15), 1 | next);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
  }
  function draw(state) {
    const can = KINDS.slice(0, MODES[state.mode].kinds);
    for (let tries = 0; ; tries++) {
      const [value, seed] = roll(state.seed);
      state.seed = seed;
      let left = value * can.reduce((sum, k) => sum + k.weight, 0);
      const kind = can.findIndex((k) => (left -= k.weight) < 0);
      if (tries > 2 || kind !== state.next) return kind;
    }
  }

  function newGame(mode, seed) {
    const { n, high } = MODES[mode];
    const state = { mode, n, high, seed: seed | 0, cells: new Array(n * n * high).fill(0), next: -1, piece: null, score: 0, layers: 0, fall: 0, rest: 0, slides: 0, over: false };
    state.next = draw(state);
    enter(state);
    return state;
  }

  const blocks = (p) => p.cells.map(([a, b, c]) => [p.x + a, p.y + b, p.z + c]);
  const at = (s, x, y, z) => (y * s.n + z) * s.n + x;
  function fits(s, p) { return blocks(p).every(([x, y, z]) => x >= 0 && z >= 0 && y >= 0 && x < s.n && z < s.n && (y >= s.high || !s.cells[at(s, x, y, z)])); }

  function enter(s) {
    const kind = s.next;
    s.next = draw(s);
    const { size, cells } = KINDS[kind];
    const low = Math.min(...cells.map((c) => c[1]));
    s.piece = { kind, cells: cells.map((c) => c.slice()), x: Math.floor((s.n - size) / 2), y: s.high - low, z: Math.floor((s.n - size) / 2) };
    Object.assign(s, { fall: 0, rest: 0, slides: 0 });
  }

  const speedOf = (s) => 1 + s.mode + Math.floor(s.layers / 3);
  /** Seconds a piece takes for one layer; people need time to turn it in their head. */
  const pace = (s) => Math.max(0.12, 1.5 * 0.86 ** (speedOf(s) - 1));

  function tryPiece(s, change) {
    if (!s.piece) return false;
    const next = { ...s.piece, ...change };
    if (!fits(s, next)) return false;
    s.piece = next;
    if (s.rest > 0 && s.slides < 10) { s.rest = 0; s.slides++; }
    return true;
  }
  const move = (s, dx, dz) => !!s.piece && tryPiece(s, { x: s.piece.x + dx, z: s.piece.z + dz });

  /** Turns the piece a quarter round an axis (0 x, 1 y, 2 z) and steps aside when something is in the way. */
  function turn(s, axis, way = 1) {
    if (!s.piece) return false;
    const { size } = KINDS[s.piece.kind];
    const [a, b] = [(axis + 1) % 3, (axis + 2) % 3];
    const cells = s.piece.cells.map((c) => { const o = c.slice(); o[a] = way > 0 ? size - 1 - c[b] : c[b]; o[b] = way > 0 ? c[a] : size - 1 - c[a]; return o; });
    const { x, y, z } = s.piece;
    for (const up of [0, 1, -1]) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (tryPiece(s, { cells, x: x + dx, y: y + up, z: z + dz })) return true;
    return false;
  }

  function landing(s) { const p = { ...s.piece }; while (fits(s, { ...p, y: p.y - 1 })) p.y--; return p; }
  function down(s) {
    if (!s.piece || !fits(s, { ...s.piece, y: s.piece.y - 1 })) return false;
    s.piece = { ...s.piece, y: s.piece.y - 1 };
    s.fall = s.rest = 0;
    return true;
  }
  function drop(s, events) {
    if (!s.piece) return;
    const goal = landing(s);
    s.score += (s.piece.y - goal.y) * 2;
    s.piece = goal;
    settle(s, events, true);
  }
  function settle(s, events, hard = false) {
    const { kind } = s.piece;
    const placed = blocks(s.piece);
    s.piece = null;
    events.push({ type: 'settle', cells: placed, hard });
    if (placed.some(([, y]) => y >= s.high)) { s.over = true; events.push({ type: 'over' }); return; }
    for (const [x, y, z] of placed) s.cells[at(s, x, y, z)] = kind + 1;
    s.score += placed.length * 2;
    const area = s.n * s.n;
    const gone = [];
    for (let y = 0; y < s.high; y++) if (s.cells.slice(y * area, (y + 1) * area).every(Boolean)) gone.push(y);
    if (gone.length) {
      const before = speedOf(s);
      for (const y of gone.slice().reverse()) { s.cells.splice(y * area, area); s.cells.push(...new Array(area).fill(0)); }
      s.layers += gone.length;
      const clean = s.cells.every((c) => !c);
      const points = [0, 100, 300, 600, 1000][Math.min(4, gone.length)] * (1 + s.mode) + (clean ? 500 : 0);
      s.score += points;
      events.push({ type: 'layers', gone, points, clean, faster: speedOf(s) > before });
    }
    enter(s);
  }

  function tick(s, dt, events) {
    if (s.over || !s.piece) return;
    if (fits(s, { ...s.piece, y: s.piece.y - 1 })) {
      s.fall += dt;
      const time = pace(s);
      while (s.fall >= time && s.piece) { const left = s.fall - time; if (!down(s)) break; s.fall = left; }
    } else { s.rest += dt; s.fall = 0; if (s.rest >= LOCK) settle(s, events); }
  }

  /** Tries all ways to put the piece down and takes the calmest: few gaps, low, flat. Gives { cells, x, z }. */
  function robot(s) {
    const { size } = KINDS[s.piece.kind];
    const seen = new Set();
    let best = null;
    const area = s.n * s.n;
    const look = (cells) => {
      const key = cells.map((c) => c.join('')).sort().join();
      if (seen.has(key)) return;
      seen.add(key);
      for (let x = -size + 1; x < s.n; x++) for (let z = -size + 1; z < s.n; z++) {
        const p = { ...s.piece, cells, x, z, y: s.high + 1 };
        if (!fits(s, p)) continue;
        const goal = landing({ ...s, piece: p });
        const grid = s.cells.slice();
        let high = 0;
        let bad = 0;
        for (const [a, b, c] of blocks(goal)) { if (b >= s.high) bad += 1000; else grid[at(s, a, b, c)] = 1; high += b; }
        let lines = 0;
        for (let y = 0; y < s.high; y++) { let full = 0; for (let i = 0; i < area; i++) full += grid[y * area + i] ? 1 : 0; if (full === area) lines++; }
        const tops = [];
        for (let i = 0; i < area; i++) { let top = 0; let holes = 0; for (let y = s.high - 1; y >= 0; y--) if (grid[y * area + i]) { if (!top) top = y + 1; } else if (top) holes++; bad += holes * 9; tops.push(top); }
        let rough = 0;
        for (let q = 0; q < s.n; q++) for (let r = 0; r < s.n; r++) { const t = tops[q * s.n + r]; if (r) rough += Math.abs(t - tops[q * s.n + r - 1]); if (q) rough += Math.abs(t - tops[(q - 1) * s.n + r]); }
        const cost = bad + rough * 0.8 + (high / goal.cells.length) * 4 - lines * 14;
        if (!best || cost < best.cost) best = { cost, cells, x, z };
      }
    };
    const spin = (cells, axis) => { const [a, b] = [(axis + 1) % 3, (axis + 2) % 3]; return cells.map((c) => { const o = c.slice(); o[a] = size - 1 - c[b]; o[b] = c[a]; return o; }); };
    let { cells } = s.piece;
    for (let i = 0; i < 6; i++) { let c = cells; for (let k = 0; k < 4; k++) { look(c); c = spin(c, 1); } cells = i % 2 ? spin(cells, 0) : spin(cells, 2); }
    return best;
  }

  return { MODES, KINDS, LOCK, newGame, blocks, fits, at, speedOf, pace, move, turn, landing, down, drop, tick, robot };
});
