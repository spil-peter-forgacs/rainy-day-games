/*
 * Rules, reasoning and levels of Dry Feet, without any drawing.
 *
 * A meadow has `cols` x `rows` cells, square (8 neighbours) or six-sided (6 neighbours, odd
 * rows shifted half a cell). Some cells hide a puddle. A dry cell shows how many puddles touch
 * it. Every meadow can be crossed by reasoning alone, starting from the cells that are open.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Lists the neighbours of every cell. */
  function neighbours(cols, rows, hex) {
    return Array.from({ length: cols * rows }, (_, c) => {
      const x = c % cols;
      const y = Math.floor(c / cols);
      const shift = y % 2 ? 0 : -1;
      const around = hex
        ? [[-1, 0], [1, 0], [shift, -1], [shift + 1, -1], [shift, 1], [shift + 1, 1]]
        : [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
      return around.map(([dx, dy]) => [x + dx, y + dy])
        .filter(([u, v]) => u >= 0 && v >= 0 && u < cols && v < rows)
        .map(([u, v]) => v * cols + u);
    });
  }

  /** Opens a dry cell, and everything around cells without puddles near. Returns the new cells. */
  function open(meadow, opened, cell) {
    if (opened[cell] || meadow.wet[cell]) return [];
    const fresh = [cell];
    opened[cell] = 1;
    for (const c of fresh) {
      if (meadow.counts[c]) continue;
      for (const d of meadow.near[c]) if (!opened[d]) { opened[d] = 1; fresh.push(d); }
    }
    return fresh;
  }

  const plural = (n) => (n === 1 ? '1 puddle' : `${n} puddles`);

  /**
   * The simplest conclusion from the open cells and the puddles known so far:
   * { dry, wet, from, why, rank }, or null. Ranks: 1 one number, 2 two numbers, 3 counting all.
   */
  function deduce(meadow, opened, known, hardest = 3) {
    const { near, counts, wet } = meadow;
    const clues = [];
    for (let c = 0; c < opened.length; c++) {
      if (!opened[c] || !counts[c]) continue;
      const unknown = near[c].filter((d) => !opened[d] && !known[d]);
      if (!unknown.length) continue;
      const need = counts[c] - near[c].filter((d) => known[d]).length;
      if (need === 0) {
        return { dry: unknown, wet: [], from: [c], rank: 1, why: `This ${counts[c]} has all its puddles, so the rest around it is dry` };
      }
      if (need === unknown.length) {
        return { dry: [], wet: unknown, from: [c], rank: 1, why: `This ${counts[c]} has no other room for its ${counts[c] === 1 ? 'puddle' : 'puddles'}` };
      }
      clues.push({ c, need, unknown });
    }
    if (hardest >= 2) {
      for (const a of clues) {
        for (const b of clues) {
          if (a === b) continue;
          const onlyA = a.unknown.filter((d) => !b.unknown.includes(d));
          if (onlyA.length === a.unknown.length || onlyA.length !== a.need - b.need) continue;
          const onlyB = b.unknown.filter((d) => !a.unknown.includes(d));
          if (!onlyA.length && !onlyB.length) continue;
          const [x, y] = [counts[a.c], counts[b.c]];
          return onlyA.length
            ? { dry: onlyB, wet: onlyA, from: [a.c, b.c], rank: 2, why: `The ${x} needs ${onlyA.length} more than the ${y} here, and only one side has room` }
            : { dry: onlyB, wet: [], from: [a.c, b.c], rank: 2, why: `The puddles of the ${x} also fill the ${y}, so its other neighbours are dry` };
        }
      }
    }
    if (hardest >= 3) {
      const unknown = [];
      let left = 0;
      for (let c = 0; c < opened.length; c++) {
        if (wet[c]) left++;
        if (known[c]) left--;
        else if (!opened[c]) unknown.push(c);
      }
      if (unknown.length && left === 0) return { dry: unknown, wet: [], from: [], rank: 3, why: 'All puddles are found, so the rest is dry' };
      if (unknown.length && left === unknown.length) return { dry: [], wet: unknown, from: [], rank: 3, why: `${plural(left)} left, and just as many cells` };
    }
    return null;
  }

  /** Reasons its way across. Returns { hard, steps } or null when it gets stuck. */
  function solve(meadow, start, hardest) {
    const opened = start.slice();
    const known = new Array(opened.length).fill(0);
    let dry = meadow.wet.filter((w) => !w).length - opened.filter(Boolean).length;
    let hard = 0;
    let steps = 0;
    while (dry > 0) {
      const step = deduce(meadow, opened, known, hardest);
      if (!step) return null;
      steps++;
      if (step.rank === 2) hard++;
      for (const c of step.wet) known[c] = 1;
      for (const c of step.dry) dry -= open(meadow, opened, c).length;
    }
    return { hard, steps };
  }

  /* ---------- Levels ---------- */

  const SIZES = [[6, 7], [7, 8], [7, 9], [8, 10], [8, 11], [9, 12], [10, 13]];

  /** What level k is made of. */
  function shapeOf(level) {
    const hex = level > 4 && level % 3 === 0;
    const [cols, rows] = SIZES[Math.min(SIZES.length - 1, Math.floor(level < 9 ? (level - 1) / 3 : 3 + (level - 9) / 14))];
    const density = Math.min(0.135 + level * 0.0015, 0.21) + (hex ? 0.075 : 0);
    return { cols, rows, hex, puddles: Math.round(cols * rows * density), hardest: level < 6 ? 1 : 3, hard: level < 6 ? 0 : Math.min(1 + Math.floor(level / 7), 9) };
  }

  /** Same level number, same meadow, on every device. */
  function createLevel(level) {
    const { cols, rows, hex, puddles, hardest, hard } = shapeOf(level);
    const near = neighbours(cols, rows, hex);
    const n = cols * rows;
    const random = rng(level * 7907);
    let best = null;
    for (let attempt = 0, count = puddles; attempt < 90 || !best; attempt++) {
      if (attempt > 90 && attempt % 40 === 0) count--;
      const start = Math.floor(rows / 2) * cols + Math.floor(random() * cols);
      const banned = new Set([start, ...near[start]]);
      const free = Array.from({ length: n }, (_, c) => c).filter((c) => !banned.has(c));
      const wet = new Array(n).fill(0);
      for (let i = 0; i < count; i++) wet[free.splice(Math.floor(random() * free.length), 1)[0]] = 1;
      const meadow = { cols, rows, hex, near, wet, counts: near.map((list) => list.reduce((sum, d) => sum + wet[d], 0)), puddles: count };
      const opened = new Array(n).fill(0);
      // Leave enough to discover.
      if (open(meadow, opened, start).length > n * 0.36 && attempt < 60) continue;
      const result = solve(meadow, opened, hardest);
      if (!result) continue;
      meadow.start = opened;
      if (!best || result.hard > best.hard) best = Object.assign(meadow, result);
      if (best.hard >= hard) break;
    }
    return best;
  }

  return { neighbours, open, deduce, solve, shapeOf, createLevel };
});
