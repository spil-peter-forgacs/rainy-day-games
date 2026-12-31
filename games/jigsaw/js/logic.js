/*
 * Rules of Jigsaw, without any drawing. The picture is cols x rows pieces of size 1. A piece lies at x, y (its upper left
 * corner without knobs), and belongs to a group that moves together. Pieces that lie right beside each other snap.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // from this level on: columns, rows of a picture that is 4 wide and 3 high
  const CURVE = [[1, 4, 3], [3, 5, 4], [6, 6, 5], [10, 7, 5], [14, 8, 6], [20, 9, 7], [28, 10, 7], [36, 10, 8], [45, 12, 9]];
  const NEAR = 0.24; // how close is close enough

  function rng(seed) {
    let s = seed | 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function createLevel(level, size = null) {
    const [, cols, rows] = size ? [0, ...size] : CURVE.filter(([from]) => level >= from).pop();
    const random = rng(level * 4423 + 17);
    // Every inner edge has a knob to one of both sides, and no two knobs are alike.
    const knob = () => ({ to: random() < 0.5 ? 1 : -1, at: 0.5 + (random() - 0.5) * 0.14, wide: 0.9 + random() * 0.25, lean: (random() - 0.5) * 0.12 });
    const down = Array.from({ length: cols * rows }, (_, i) => (i % cols < cols - 1 ? knob() : null)); // between a piece and the one to its right
    const over = Array.from({ length: cols * rows }, (_, i) => (i < cols * (rows - 1) ? knob() : null)); // and the one below it
    return { level, cols, rows, right: down, below: over, count: cols * rows };
  }
  const home = (level, i) => [i % level.cols, Math.floor(i / level.cols)];

  /** `spots` are places for loose pieces; they are given out by luck. */
  function newGame(level, spots, random = Math.random) {
    const order = spots.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    return { at: Array.from({ length: level.count }, (_, i) => order[i % order.length].slice()), group: Array.from({ length: level.count }, (_, i) => i), top: Array.from({ length: level.count }, (_, i) => i) };
  }
  const members = (s, i) => s.group.map((g, k) => (g === s.group[i] ? k : -1)).filter((k) => k >= 0);
  /** Group -1 is the frame: its pieces lie where they belong and stay there. */
  const fixed = (s, i) => s.group[i] === -1;

  function lift(s, i) { const m = new Set(members(s, i)); s.top = s.top.filter((k) => !m.has(k)).concat(s.top.filter((k) => m.has(k))); }
  function move(s, i, dx, dy) { if (fixed(s, i)) return; for (const k of members(s, i)) { s.at[k][0] += dx; s.at[k][1] += dy; } }
  /** After a piece was let go: joins it with what lies right beside it. Gives how many joints were made. */
  function drop(level, s, i) {
    let joints = 0;
    for (let again = true; again && !fixed(s, i);) {
      again = false;
      const mine = members(s, i);
      for (const k of mine) {
        const [hx, hy] = home(level, k);
        if (Math.abs(s.at[k][0] - hx) < NEAR && Math.abs(s.at[k][1] - hy) < NEAR) { for (const m of mine) { s.at[m] = home(level, m); s.group[m] = -1; } joints++; break; }
        const beside = [[hx - 1, hy], [hx + 1, hy], [hx, hy - 1], [hx, hy + 1]].filter(([x, y]) => x >= 0 && y >= 0 && x < level.cols && y < level.rows).map(([x, y]) => y * level.cols + x);
        const n = beside.find((o) => { if (s.group[o] === s.group[k]) return false; const [ox, oy] = home(level, o); return Math.abs(s.at[o][0] - s.at[k][0] - (ox - hx)) < NEAR && Math.abs(s.at[o][1] - s.at[k][1] - (oy - hy)) < NEAR; });
        if (n === undefined) continue;
        const [ox, oy] = home(level, n);
        const [dx, dy] = [s.at[n][0] - (ox - hx) - s.at[k][0], s.at[n][1] - (oy - hy) - s.at[k][1]];
        for (const m of mine) { s.at[m][0] += dx; s.at[m][1] += dy; }
        const g = s.group[n];
        for (const m of mine) s.group[m] = g;
        joints++;
        again = true;
        break;
      }
    }
    return joints;
  }
  const done = (s) => s.group.every((g) => g === s.group[0]);
  const isEdge = (level, i) => { const [x, y] = home(level, i); return x === 0 || y === 0 || x === level.cols - 1 || y === level.rows - 1; };

  return { CURVE, NEAR, createLevel, newGame, home, members, fixed, lift, move, drop, done, isEdge };
});
