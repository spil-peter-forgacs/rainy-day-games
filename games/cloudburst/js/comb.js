/*
 * A honeycomb of balls that grows at the top, for Cloudburst and Grumpy Cloud. No drawing in here.
 * `rows` go from the top down: { odd, cells }, where cells holds colour numbers or NONE and an odd row is moved half a
 * ball to the right and is one shorter. Row r lies at y = top + r * HIGH; one unit is one ball.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Comb = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 9;
  const NONE = -1;
  const SUN = 9; // a ball that takes everything round it along
  const HIGH = Math.sqrt(3) / 2;
  const TOUCH = 0.86; // so that a ball fits through a gap

  /** Next number between 0 and 1 for a state with a `seed`. */
  function roll(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const xOf = (row, c) => c + (row.odd ? 1 : 0.5);
  const at = (rows, r, c) => (rows[r] && c >= 0 && c < rows[r].cells.length ? rows[r].cells[c] : NONE);
  /** The places round a place, also empty ones. */
  function around(rows, r, c) {
    const shift = rows[r].odd ? 0 : -1;
    return [[r, c - 1], [r, c + 1], [r - 1, c + shift], [r - 1, c + shift + 1], [r + 1, c + shift], [r + 1, c + shift + 1]]
      .filter(([a, b]) => rows[a] && b >= 0 && b < rows[a].cells.length);
  }
  const emptyRow = (odd) => ({ odd, cells: new Array(odd ? COLS - 1 : COLS).fill(NONE) });

  /** A new row at the top, often in the colours of the one below, so there is something to aim for. */
  function addRow(s, colors, { full = 1, clump = 0.42, sun = 0 } = {}) {
    const row = emptyRow(s.rows.length ? !s.rows[0].odd : false);
    s.rows.unshift(row);
    row.cells.forEach((_, c) => {
      const near = around(s.rows, 0, c).map(([a, b]) => s.rows[a].cells[b]).filter((v) => v >= 0 && v < colors);
      if (roll(s) > full) return;
      row.cells[c] = roll(s) < sun ? SUN : near.length && roll(s) < clump ? near[Math.floor(roll(s) * near.length)] : Math.floor(roll(s) * colors);
    });
    return row;
  }

  const left = (rows) => { const set = new Set(); for (const row of rows) for (const v of row.cells) if (v !== NONE && v !== SUN) set.add(v); return [...set].sort(); };
  const count = (rows) => rows.reduce((n, row) => n + row.cells.filter((v) => v !== NONE).length, 0);
  /** Number of the lowest row with a ball, or -1. */
  function lowest(rows) { for (let r = rows.length - 1; r >= 0; r--) if (rows[r].cells.some((v) => v !== NONE)) return r; return -1; }

  function group(rows, r, c) {
    const color = rows[r].cells[c];
    const list = [[r, c]];
    const seen = new Set([r * 20 + c]);
    for (const [a, b] of list) for (const [p, q] of around(rows, a, b)) if (rows[p].cells[q] === color && !seen.has(p * 20 + q)) { seen.add(p * 20 + q); list.push([p, q]); }
    return list;
  }
  /** Balls that hang on nothing any more. */
  function loose(rows) {
    const seen = new Set();
    const list = [];
    if (rows[0]) rows[0].cells.forEach((v, c) => { if (v !== NONE) { list.push([0, c]); seen.add(c); } });
    for (const [a, b] of list) for (const [p, q] of around(rows, a, b)) if (rows[p].cells[q] !== NONE && !seen.has(p * 20 + q)) { seen.add(p * 20 + q); list.push([p, q]); }
    const out = [];
    rows.forEach((row, r) => row.cells.forEach((v, c) => { if (v !== NONE && !seen.has(r * 20 + c)) out.push([r, c]); }));
    return out;
  }

  /** The empty place nearest to x, y (y counted from the first row) that touches a ball or is in the first row. */
  function place(rows, x, y, free = true) {
    while (rows.length < Math.floor(y / HIGH) + 3) rows.push(emptyRow(rows.length ? !rows[rows.length - 1].odd : false));
    let best = null;
    let nearest = Infinity;
    for (let r = Math.max(0, Math.floor(y / HIGH) - 1); r < rows.length && r < y / HIGH + 2; r++) rows[r].cells.forEach((v, c) => {
      if (v !== NONE || (!(free && r === 0) && !around(rows, r, c).some(([p, q]) => rows[p].cells[q] !== NONE))) return;
      const d = (xOf(rows[r], c) - x) ** 2 + (r * HIGH - y) ** 2;
      if (d < nearest) { nearest = d; best = [r, c]; }
    });
    return best;
  }

  /** Puts a ball down. Gives { r, c, popped, fallen } with [x, y, colour] of every ball that goes; y from the first row. */
  function land(rows, [r, c], color) {
    rows[r].cells[c] = color;
    const suns = around(rows, r, c).filter(([p, q]) => rows[p].cells[q] === SUN);
    let gone = group(rows, r, c);
    if (gone.length < 3) gone = [];
    // Suns light up when a ball touches them, and take along all balls round them.
    const seen = new Set(gone.map(([p, q]) => p * 20 + q));
    for (const spot of gone) for (const [p, q] of around(rows, ...spot)) if (rows[p].cells[q] === SUN) suns.push([p, q]);
    for (const [p, q] of suns) {
      if (seen.has(`s${p},${q}`)) continue;
      seen.add(`s${p},${q}`);
      for (const [a, b] of [[p, q], ...around(rows, p, q)]) {
        const v = rows[a].cells[b];
        if (v === NONE) continue;
        if (v === SUN && (a !== p || b !== q)) suns.push([a, b]);
        if (!seen.has(a * 20 + b)) { seen.add(a * 20 + b); gone.push([a, b]); }
      }
    }
    const tell = ([a, b]) => [xOf(rows[a], b), a * HIGH, rows[a].cells[b]];
    const popped = gone.map(tell);
    for (const [a, b] of gone) rows[a].cells[b] = NONE;
    const down = gone.length ? loose(rows) : [];
    const fallen = down.map(tell);
    for (const [a, b] of down) rows[a].cells[b] = NONE;
    while (rows.length > 1 && rows[rows.length - 1].cells.every((v) => v === NONE)) rows.pop();
    return { r, c, popped, fallen, suns: suns.length };
  }

  /** Moves a ball { x, y, dx, dy } on by `far`; `top` is where the first row lies. True when it touches a ball. */
  function fly(ball, far, rows, top) {
    for (let left_ = far; left_ > 0;) {
      const d = Math.min(0.12, left_);
      left_ -= d;
      ball.x += ball.dx * d;
      ball.y += ball.dy * d;
      if (ball.x < 0.5) { ball.x = 1 - ball.x; ball.dx = Math.abs(ball.dx); ball.bounced = true; }
      if (ball.x > COLS - 0.5) { ball.x = 2 * COLS - 1 - ball.x; ball.dx = -Math.abs(ball.dx); ball.bounced = true; }
      const mid = (ball.y - top) / HIGH;
      for (let r = Math.max(0, Math.floor(mid - 1)); r <= Math.min(rows.length - 1, Math.ceil(mid + 1)); r++) {
        const y = top + r * HIGH - ball.y;
        if (Math.abs(y) > TOUCH) continue;
        for (let c = 0; c < rows[r].cells.length; c++) if (rows[r].cells[c] !== NONE && (xOf(rows[r], c) - ball.x) ** 2 + y * y < TOUCH * TOUCH) return true;
      }
    }
    return false;
  }

  return { COLS, NONE, SUN, HIGH, TOUCH, roll, xOf, at, around, emptyRow, addRow, left, count, lowest, group, loose, place, land, fly };
});
