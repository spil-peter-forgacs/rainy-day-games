/*
 * Rules of Light Beam, without any drawing. Light is a sum of red 1, green 2 and blue 4, so 7 is white. It goes from cell
 * to cell in the directions up 0, right 1, down 2, left 3. Mirrors stand like / (0) or \ (1) and are turned by a tap, half
 * mirrors let light through as well, prisms bend red to its left and blue to its right, hedges stop it, and flowers drink it.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const bend = (d, turn) => (turn ? 3 - d : d ^ 1); // \ and /
  const COLORS = ['', 'red', 'green', 'yellow', 'blue', 'pink', 'sky blue', 'white'];

  function rng(seed) {
    let s = seed | 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /** Follows all light. things: { kind, turn, dir, color } by cell or null. Gives the pieces of beam and what each flower gets. */
  function trace(level, turns) {
    const { cols, rows, things } = level;
    const seen = new Uint8Array(cols * rows * 4); // what has passed already, by cell and direction
    const got = new Map();
    const lines = []; // [cell, direction, color]: light that goes from this cell to the next
    const todo = [];
    things.forEach((t, c) => { if (t && t.kind === 'lamp') todo.push([c, t.dir, t.color]); });
    while (todo.length) {
      const [c, d, color] = todo.pop();
      const fresh = color & ~seen[c * 4 + d];
      if (!fresh) continue;
      seen[c * 4 + d] |= fresh;
      lines.push([c, d, fresh]);
      const [x, y] = [(c % cols) + DX[d], Math.floor(c / cols) + DY[d]];
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      const n = y * cols + x;
      const t = things[n];
      if (!t) todo.push([n, d, fresh]);
      else if (t.kind === 'flower') got.set(n, (got.get(n) || 0) | fresh);
      else if (t.kind === 'mirror') todo.push([n, bend(d, turns[t.i]), fresh]);
      else if (t.kind === 'half') todo.push([n, bend(d, turns[t.i]), fresh], [n, d, fresh]);
      else if (t.kind === 'prism') { if (fresh & 1) todo.push([n, (d + 3) % 4, 1]); if (fresh & 2) todo.push([n, d, 2]); if (fresh & 4) todo.push([n, (d + 1) % 4, 4]); }
    }
    return { lines, got };
  }
  const solved = (level, turns, light = trace(level, turns)) => level.flowers.every((c) => light.got.get(c) === level.things[c].color);

  /** The fewest taps, tried out over all ways the mirrors can stand: { taps, turns }. */
  function best(level, from) {
    const n = level.turning;
    let found = null;
    const sets = Array.from({ length: 1 << n }, (_, i) => i);
    const bits = (i) => { let k = 0; while (i) { k += i & 1; i >>= 1; } return k; };
    for (const set of sets) {
      const taps = bits(set);
      if (found && taps >= found.taps) continue;
      const turns = from.map((t, i) => t ^ ((set >> i) & 1));
      if (solved(level, turns)) found = { taps, turns };
    }
    return found;
  }

  function sizeOf(level) { const k = Math.min(9, Math.floor((level - 1) / 3)); return [5 + Math.ceil(Math.min(k, 4) / 2), 6 + Math.min(3, Math.floor((k + 1) / 2))]; }
  function tryLevel(level, attempt) {
    const random = rng(level * 7307 + attempt * 611953);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const [cols, rows] = sizeOf(level);
    const N = cols * rows;
    const things = new Array(N).fill(null);
    const lit = new Uint8Array(N); // cells light goes through: nothing may be put there later
    const hard = Math.min(1, level / 45);
    const want = Math.min(11, 2 + Math.floor(level / 3.2)); // pieces that turn
    const lamps = level < 6 ? 1 : level < 20 ? 1 + (random() < 0.5 ? 1 : 0) : 1 + Math.floor(random() * 2.6);
    const beams = [];
    for (let i = 0; i < lamps; i++) {
      const side = Math.floor(random() * 4);
      const c = side % 2 ? Math.floor(random() * rows) * cols + (side === 1 ? 0 : cols - 1) : (side === 0 ? rows - 1 : 0) * cols + Math.floor(random() * cols);
      if (things[c]) return null;
      const color = level < 4 ? pick([1, 2, 4, 3]) : level < 8 ? 7 : lamps === 1 ? 7 : pick([1, 2, 4, 3, 5, 6, 7, 7]);
      things[c] = { kind: 'lamp', dir: side, color };
      beams.push([c, side, color]);
    }
    let turning = 0;
    const flowers = [];
    let prisms = level < 5 ? 0 : 1 + Math.floor(hard * 1.7);
    let halves = level < 8 ? 0 : Math.floor(random() * (1.6 + hard * 2));
    while (beams.length) {
      const [c, d, color] = beams.splice(Math.floor(random() * beams.length), 1)[0];
      const free = [];
      let [x, y] = [c % cols, Math.floor(c / cols)];
      for (;;) { x += DX[d]; y += DY[d]; const n = y * cols + x; if (x < 0 || y < 0 || x >= cols || y >= rows || things[n]) break; free.push(n); }
      const goal = x < 0 || y < 0 || x >= cols || y >= rows ? null : things[y * cols + x];
      if (goal && goal.kind === 'flower' && random() < 0.8) { for (const n of free) lit[n] = 1; continue; } // two colours meet in one flower
      const spots = free.filter((n) => !lit[n]);
      if (!spots.length) return null;
      const more = turning < want && spots.length > 0;
      const at = more ? pick(spots.slice(0, 4)) : pick(spots.slice(-3));
      for (const n of free) { if (n === at) break; lit[n] = 1; }
      if (!more) { things[at] = { kind: 'flower', color: 0 }; flowers.push(at); continue; }
      if (prisms && (color === 7 || (color & (color - 1) && random() < 0.5)) && random() < 0.75) {
        prisms--;
        things[at] = { kind: 'prism' };
        if (color & 1) beams.push([at, (d + 3) % 4, 1]);
        if (color & 2) beams.push([at, d, 2]);
        if (color & 4) beams.push([at, (d + 1) % 4, 4]);
        continue;
      }
      const kind = halves && random() < 0.4 ? 'half' : 'mirror';
      if (kind === 'half') halves--;
      const turn = random() < 0.5 ? 0 : 1;
      things[at] = { kind, turn, i: turning++ };
      beams.push([at, bend(d, turn), color]);
      if (kind === 'half') beams.push([at, d, color]);
    }
    // Mirrors that are not needed, and hedges.
    const empty = () => { const list = things.map((_, c) => c).filter((c) => !things[c] && !lit[c]); return list.length ? pick(list) : -1; };
    for (let i = 0; i < Math.floor(level / 7) && turning < 12; i++) { const c = empty(); if (c >= 0) things[c] = { kind: 'mirror', turn: random() < 0.5 ? 0 : 1, i: turning++ }; }
    for (let i = 0; i < 2 + Math.floor(random() * 3 + level / 12); i++) { const c = empty(); if (c >= 0) things[c] = { kind: 'hedge' }; }
    const made = { cols, rows, things, flowers, turning };
    const turns = new Array(turning).fill(0);
    things.forEach((t) => { if (t && t.i !== undefined) turns[t.i] = t.turn; });
    const { got, lines } = trace(made, turns);
    for (const c of flowers) { if (!got.get(c)) return null; things[c].color = got.get(c); }
    if (level > 5 && flowers.length < 2) return null;
    // Every lamp's own glass must stay clear of other light.
    if (lines.length > N * 1.3) return null;
    let start = null;
    for (let k = 0; k < 6; k++) {
      const from = turns.map((t) => (random() < 0.5 ? t : 1 - t));
      if (solved(made, from)) continue;
      const b = best(made, from);
      if (!start || b.taps > start.taps) start = { from, ...b };
    }
    if (!start || start.taps < Math.min(6, 1 + Math.floor(level / 5))) return null;
    return { ...made, level, start: start.from, target: start.taps, answer: start.turns };
  }
  const cache = new Map();
  function createLevel(level) {
    if (!cache.has(level)) { let made = null; for (let a = 0; !made; a++) made = tryLevel(level, a); cache.set(level, made); }
    return cache.get(level);
  }
  return { DX, DY, COLORS, bend, trace, solved, best, sizeOf, createLevel, tryLevel };
});
