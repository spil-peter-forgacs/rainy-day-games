/*
 * Rules, levels and hints of Stained Glass, without any drawing.
 *
 * The window is a flat array of cols x rows cells, row by row. A cell holds
 *   null                          an open place
 *   { wall: true }                a grey stone; its row and column can never be cleared
 *   { c, s, old }                 a pane with a colour and a picture
 *   { sides: [up, right, down, left], old }   a mosaic with a colour, or CLEAR, on every side
 * `old` marks the cracked panes that have to go. A pane must touch another one, and match all
 * its neighbours. A full row or column disappears.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CLEAR = -1;
  const RACK = 3; // panes to choose from

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (list, random) => list[Math.floor(random() * list.length)];
  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /** The cell on side 0 up, 1 right, 2 down, 3 left, or -1. */
  function beside({ cols, rows }, at, side) {
    const x = at % cols;
    const y = Math.floor(at / cols);
    if (side === 0) return y ? at - cols : -1;
    if (side === 1) return x < cols - 1 ? at + 1 : -1;
    if (side === 2) return y < rows - 1 ? at + cols : -1;
    return x ? at - 1 : -1;
  }

  /** Whether pane `a` goes with pane `b` lying on its side `side`. */
  function goes(a, b, side) {
    const [mine, theirs] = [a.sides ? a.sides[side] : a.c, b.sides ? b.sides[(side + 2) % 4] : b.c];
    if (mine === CLEAR || theirs === CLEAR || mine === theirs) return true;
    return !a.sides && !b.sides && a.s === b.s;
  }

  const isPane = (cell) => !!cell && !cell.wall;

  /** Whether a pane may be put here: it touches at least one other and goes with all of them. */
  function fits(size, cells, at, pane) {
    if (cells[at]) return false;
    let touching = 0;
    for (let side = 0; side < 4; side++) {
      const next = beside(size, at, side);
      if (next < 0 || !isPane(cells[next])) continue;
      if (!goes(pane, cells[next], side)) return false;
      touching++;
    }
    return touching > 0;
  }

  const places = (size, cells, pane) => cells.reduce((list, c, at) => (fits(size, cells, at, pane) ? list.concat(at) : list), []);

  /** Every row and column as a list of cells. */
  function linesOf({ cols, rows }) {
    const lines = [];
    for (let y = 0; y < rows; y++) lines.push(Array.from({ length: cols }, (_, x) => y * cols + x));
    for (let x = 0; x < cols; x++) lines.push(Array.from({ length: rows }, (_, y) => y * cols + x));
    return lines;
  }

  /** Puts a pane in place and takes full lines away: { cells, gone: [cell], lines }. */
  function put(size, cells, at, pane) {
    const next = cells.slice();
    next[at] = pane;
    const full = linesOf(size).filter((line) => line.includes(at) && line.every((c) => isPane(next[c])));
    const gone = [...new Set(full.flat())];
    for (const c of gone) next[c] = null;
    return { cells: next, gone, lines: full.length };
  }

  const oldLeft = (cells) => cells.filter((c) => c && c.old).length;
  const isDone = (cells) => !oldLeft(cells);

  /* ---------- Levels ---------- */

  function shapeOf(level) {
    const [cols, rows] = level < 4 ? [5, 6] : level < 9 ? [6, 8] : level < 16 ? [7, 10] : [8, 12];
    const breather = level > 9 && level % 6 === 0;
    return {
      cols, rows,
      colors: level < 3 ? 3 : level < 9 ? 4 : level < 24 ? 5 : 6,
      pictures: level < 3 ? 3 : level < 9 ? 4 : level < 24 ? 5 : 6,
      lines: level < 3 ? 1 : level < 9 ? 2 : level < 20 ? 3 : level < 45 ? 4 : 5,
      share: Math.max(0.3, 0.62 - level * 0.006) + (breather ? 0.12 : 0), // how much of a line is there at the start
      mosaics: level < 3 ? 0 : 0.2,
      walls: level < 9 ? 0 : Math.min(2 + Math.floor(level / 7), 8) - (breather ? 2 : 0),
    };
  }

  /** A pane that goes with everything around this place. */
  function suitable(size, cells, at, shape, random) {
    const near = [];
    for (let side = 0; side < 4; side++) {
      const next = beside(size, at, side);
      if (next >= 0 && isPane(cells[next])) near.push([side, cells[next]]);
    }
    if (random() > shape.mosaics) {
      const options = [];
      for (let c = 0; c < shape.colors; c++) for (let s = 0; s < shape.pictures; s++) if (near.every(([side, b]) => goes({ c, s }, b, side))) options.push({ c, s });
      if (options.length) return pick(options, random);
    }
    // A mosaic always works: every side takes the colour it touches.
    const sides = [0, 1, 2, 3].map(() => (random() < 0.4 ? CLEAR : Math.floor(random() * shape.colors)));
    for (const [side, b] of near) {
      const color = b.sides ? b.sides[(side + 2) % 4] : b.c;
      sides[side] = color === CLEAR || random() < 0.25 ? CLEAR : color;
    }
    if (sides.every((c) => c === CLEAR)) sides[(near.length ? near[0][0] + 2 : 0) % 4] = Math.floor(random() * shape.colors);
    return { sides };
  }

  function tryLevel(shape, random) {
    const { cols, rows } = shape;
    const size = { cols, rows };
    const all = linesOf(size);
    // Lines to clear, not all next to each other.
    const plan = [];
    for (const k of shuffle([...all.keys()], random)) {
      if (plan.length === shape.lines) break;
      const isRow = (i) => i < rows;
      if (plan.some((p) => isRow(p) === isRow(k) && Math.abs(p - k) < 2)) continue;
      if (plan.length && plan.filter((p) => isRow(p) === isRow(k)).length > shape.lines / 2) continue;
      plan.push(k);
    }
    if (plan.length < shape.lines) return null;
    let cells = new Array(cols * rows).fill(null);
    const planned = new Set(plan.flatMap((k) => all[k]));
    for (const at of shuffle(cells.map((_, i) => i).filter((i) => !planned.has(i)), random).slice(0, shape.walls)) cells[at] = { wall: true };
    // Cracked panes: a piece of every planned line, side by side.
    for (const k of plan) {
      const line = all[k];
      const count = Math.max(2, Math.round(line.length * shape.share * (0.8 + random() * 0.4)));
      const from = Math.floor(random() * (line.length - count + 1));
      for (const at of line.slice(from, from + count)) if (!cells[at]) cells[at] = { ...suitable(size, cells, at, shape, random), old: true };
    }
    if (all.some((line) => line.every((c) => isPane(cells[c])))) return null;
    const start = cells;

    // Now solve it, and give the player exactly the panes that were used.
    const queue = [];
    const route = [];
    for (const k of plan) {
      const line = all[k];
      while (line.some((c) => cells[c] && cells[c].old)) {
        // The next open place beside a pane; sometimes from the other end.
        const open = line.filter((c) => !cells[c] && [0, 1, 2, 3].some((side) => { const n = beside(size, c, side); return n >= 0 && isPane(cells[n]); }));
        if (!open.length) return null;
        const at = pick(open, random);
        const pane = suitable(size, cells, at, shape, random);
        if (!fits(size, cells, at, pane)) return null;
        queue.push(pane);
        route.push(at);
        ({ cells } = put(size, cells, at, pane));
        if (queue.length > 90) return null;
      }
    }
    if (!isDone(cells) || queue.length < 3) return null;
    return { ...size, colors: shape.colors, pictures: shape.pictures, start, queue, route };
  }

  /** Same level number, same window, on every device. */
  function createLevel(number) {
    const shape = shapeOf(number);
    const random = rng(number * 6733 + 11);
    for (;;) {
      const level = tryLevel(shape, random);
      if (level) return { number, ...level };
    }
  }

  /** Pane number n of the queue. After the planned ones it goes on for ever, with many mosaics. */
  function paneAt(level, n) {
    if (n < level.queue.length) return level.queue[n];
    const random = rng(level.number * 977 + n * 7919);
    random();
    if (random() < 0.4) return { sides: [0, 1, 2, 3].map(() => (random() < 0.5 ? CLEAR : Math.floor(random() * level.colors))) };
    return { c: Math.floor(random() * level.colors), s: Math.floor(random() * level.pictures) };
  }

  /* ---------- Playing ---------- */

  /** state: { cells, rack: numbers in the queue, next, used } */
  const newGame = (level) => ({ cells: level.start, rack: [0, 1, 2], next: RACK, used: 0 });

  /** Uses rack place k at a cell. Returns { state, gone, lines } or null. */
  function play(level, state, k, at) {
    const pane = paneAt(level, state.rack[k]);
    if (!fits(level, state.cells, at, pane)) return null;
    const { cells, gone, lines } = put(level, state.cells, at, pane);
    return { state: refill(state, k, cells), gone, lines };
  }

  /** Throws a pane away, which counts like using it. */
  const drop = (state, k) => refill(state, k, state.cells);

  function refill(state, k, cells) {
    const rack = state.rack.filter((_, i) => i !== k).concat(state.next); // in order, so the oldest is first
    return { cells, rack, next: state.next + 1, used: state.used + 1 };
  }

  const isStuck = (level, state) => !state.rack.some((n) => places(level, state.cells, paneAt(level, n)).length);

  /**
   * A good step: { k, at }, or { k, at: -1 } to throw a pane away. `sure` says it is on the way
   * that certainly works.
   */
  function advise(level, state) {
    const n = state.used;
    if (n < level.queue.length && state.rack[0] === n) {
      // Still on the planned way?
      let { cells } = newGame(level);
      for (let i = 0; i < n; i++) ({ cells } = put(level, cells, level.route[i], level.queue[i]));
      if (cells.every((c, i) => c === state.cells[i] || JSON.stringify(c) === JSON.stringify(state.cells[i]))) return { k: 0, at: level.route[n], sure: true };
    }
    const lines = linesOf(level).filter((line) => !line.some((c) => state.cells[c] && state.cells[c].wall) && line.some((c) => state.cells[c] && state.cells[c].old));
    let best = null;
    state.rack.forEach((q, k) => {
      const pane = paneAt(level, q);
      for (const at of places(level, state.cells, pane)) {
        const after = put(level, state.cells, at, pane);
        let value = (oldLeft(state.cells) - oldLeft(after.cells)) * 30;
        for (const line of lines) {
          if (!line.includes(at)) continue;
          const old = line.filter((c) => state.cells[c] && state.cells[c].old).length;
          const full = line.filter((c) => state.cells[c]).length / line.length;
          value += 4 * old * full + 6 * full * full;
        }
        // Open places beside it become harder to fill, less so beside a clear side.
        for (let side = 0; side < 4; side++) {
          const next = beside(level, at, side);
          if (next < 0 || state.cells[next]) continue;
          const crowd = [0, 1, 2, 3].filter((s) => { const m = beside(level, next, s); return m >= 0 && isPane(after.cells[m]); }).length;
          value -= (crowd - 1) * (pane.sides && pane.sides[side] === CLEAR ? 0.6 : 2);
        }
        if (pane.sides) value -= 1.5;
        if (!best || value > best.value) best = { value, k, at };
      }
    });
    // When panes have been thrown away for a while, anything in a useful line will do.
    const patience = state.used > level.queue.length * 2 ? -9 : 0.5;
    if (best && best.value > patience) return best;
    return { k: state.rack.length - 1, at: -1 };
  }

  return { CLEAR, RACK, beside, goes, fits, places, put, linesOf, oldLeft, isDone, shapeOf, createLevel, paneAt, newGame, play, drop, isStuck, advise };
});
