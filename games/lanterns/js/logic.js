/*
 * Rules, reasoning and levels of Lanterns, without any drawing.
 *
 * A house of size x size cells. A wall is -1, or 0 to 4 when it says how many lanterns stand
 * right beside it; a floor is null. A lantern lights its own cell and shines along the row and
 * column up to the next wall. Every floor must be lit, and lanterns may not shine on each other.
 * Every house can be solved by reasoning alone, so there is one solution.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [EMPTY, LAMP, CROSS] = [0, 1, 2]; // what is known or placed on a floor

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /** For every cell the floors beside it, and the floors it can see. */
  function survey(size, walls) {
    const beside = [];
    const sees = [];
    for (let c = 0; c < size * size; c++) {
      const [x, y] = [c % size, Math.floor(c / size)];
      beside[c] = [];
      sees[c] = [];
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        for (let u = x + dx, v = y + dy, first = true; u >= 0 && v >= 0 && u < size && v < size; u += dx, v += dy, first = false) {
          const d = v * size + u;
          if (walls[d] !== null) break;
          if (first) beside[c].push(d);
          sees[c].push(d);
        }
      }
    }
    return { size, walls, beside, sees, floors: walls.map((w, c) => (w === null ? c : -1)).filter((c) => c >= 0) };
  }

  const isLit = (house, marks, c) => marks[c] === LAMP || house.sees[c].some((d) => marks[d] === LAMP);
  /** Whether a lantern could still stand here. */
  const isOpen = (house, marks, c) => marks[c] === EMPTY && !isLit(house, marks, c);

  /** Lanterns that shine on each other, and walls whose number can't be right. */
  function faults(house, marks) {
    const lamps = house.floors.filter((c) => marks[c] === LAMP && house.sees[c].some((d) => marks[d] === LAMP));
    const walls = house.walls.map((w, c) => c).filter((c) => house.walls[c] >= 0 && house.walls[c] !== null
      && house.beside[c].filter((d) => marks[d] === LAMP).length > house.walls[c]);
    return { lamps, walls };
  }

  function isSolved(house, marks) {
    const { lamps } = faults(house, marks);
    return !lamps.length && house.floors.every((c) => isLit(house, marks, c))
      && house.walls.every((w, c) => w === null || w < 0 || house.beside[c].filter((d) => marks[d] === LAMP).length === w);
  }

  const numbered = (house) => house.walls.map((w, c) => c).filter((c) => house.walls[c] !== null && house.walls[c] >= 0);

  /** What goes wrong at once with these marks: { wall } or { dark }, or null. */
  function trouble(house, marks) {
    for (const wall of numbered(house)) {
      const around = house.beside[wall];
      const lamps = around.filter((d) => marks[d] === LAMP).length;
      if (lamps > house.walls[wall] || lamps + around.filter((d) => isOpen(house, marks, d)).length < house.walls[wall]) return { wall };
    }
    for (const c of house.floors) {
      if (!isLit(house, marks, c) && !isOpen(house, marks, c) && !house.sees[c].some((d) => isOpen(house, marks, d))) return { dark: c };
    }
    return null;
  }

  /**
   * The simplest conclusion from what is known: { lamps, crosses, from, why, rank }, or null.
   * Rank 1 looks at one number or one floor, rank 2 thinks one step ahead.
   */
  function deduce(house, marks, hardest = 2) {
    for (const wall of numbered(house)) {
      const n = house.walls[wall];
      const lamps = house.beside[wall].filter((d) => marks[d] === LAMP).length;
      const open = house.beside[wall].filter((d) => isOpen(house, marks, d));
      if (!open.length) continue;
      if (lamps === n) {
        return { lamps: [], crosses: open, from: [wall], rank: 1, why: n ? `This ${n} has all its lanterns` : 'No lanterns beside a 0' };
      }
      if (n - lamps === open.length) {
        return { lamps: open, crosses: [], from: [wall], rank: 1, why: `This ${n} needs a lantern on every place that is left` };
      }
    }
    for (const c of house.floors) {
      if (isLit(house, marks, c)) continue;
      const places = [c, ...house.sees[c]].filter((d) => isOpen(house, marks, d));
      if (places.length !== 1) continue;
      return {
        lamps: places, crosses: [], from: places[0] === c ? [] : [c], rank: 1,
        why: places[0] === c ? 'No other lantern can light this place' : 'Only a lantern here can still light that place',
      };
    }
    if (hardest < 2) return null;
    for (const c of house.floors) {
      if (!isOpen(house, marks, c)) continue;
      const next = marks.slice();
      next[c] = LAMP;
      const bad = trouble(house, next);
      if (bad) {
        return bad.dark !== undefined
          ? { lamps: [], crosses: [c], from: [bad.dark], rank: 2, why: 'A lantern here would leave that place dark for good' }
          : { lamps: [], crosses: [c], from: [bad.wall], rank: 2, why: `A lantern here would make this ${house.walls[bad.wall]} impossible` };
      }
      next[c] = CROSS;
      const missing = trouble(house, next);
      if (missing) {
        return { lamps: [c], crosses: [], from: [missing.wall === undefined ? missing.dark : missing.wall], rank: 2, why: missing.wall === undefined ? 'Without a lantern here, that place stays dark' : `Without a lantern here, this ${house.walls[missing.wall]} is impossible` };
      }
    }
    return null;
  }

  /** Reasons its way to the end. Returns { marks, hard, steps } or null when it gets stuck. */
  function solve(house, hardest = 2) {
    const marks = house.walls.map(() => EMPTY);
    let hard = 0;
    let steps = 0;
    while (!isSolved(house, marks)) {
      const step = deduce(house, marks, hardest);
      if (!step) return null;
      for (const c of step.lamps) marks[c] = LAMP;
      for (const c of step.crosses) marks[c] = CROSS;
      steps++;
      if (step.rank === 2) hard++;
    }
    return { marks, hard, steps };
  }

  /* ---------- Levels ---------- */

  function shapeOf(level) {
    const size = level < 3 ? 5 : level < 7 ? 6 : level < 16 ? 7 : level < 32 ? 8 : level < 60 ? 9 : 10;
    return { size, hardest: level < 8 ? 1 : 2, hard: level < 8 ? 0 : Math.min(1 + Math.floor(level / 8), 10), walls: 0.2 + ((level * 7) % 5) * 0.02 };
  }

  function tryHouse(size, share, hardest, random) {
    const n = size * size;
    const walls = new Array(n).fill(null);
    // Walls lie opposite each other, like in a well-built house.
    for (const c of shuffle([...Array(Math.ceil(n / 2)).keys()], random).slice(0, Math.round((n * share) / 2))) { walls[c] = -1; walls[n - 1 - c] = -1; }
    const house = survey(size, walls);
    // Any lanterns that light everything and don't see each other.
    const marks = walls.map(() => EMPTY);
    for (const c of shuffle(house.floors.slice(), random)) if (!isLit(house, marks, c)) marks[c] = LAMP;
    for (let c = 0; c < n; c++) if (walls[c] !== null) walls[c] = house.beside[c].filter((d) => marks[d] === LAMP).length;
    if (!solve(house, hardest)) return null;
    // Leave numbers out as long as reasoning still gets there.
    for (const c of shuffle(numbered(house), random)) {
      const was = walls[c];
      walls[c] = -1;
      if (!solve(house, hardest)) walls[c] = was;
    }
    return { house, ...solve(house, hardest) };
  }

  /** Same level number, same house, on every device. */
  function createLevel(level) {
    const { size, hardest, hard, walls } = shapeOf(level);
    const random = rng(level * 6871);
    let best = null;
    for (let attempt = 0, found = 0; attempt < 3000 && (!best || found < 6); attempt++) {
      const next = tryHouse(size, walls, hardest, random);
      if (!next) continue;
      found++;
      if (!best || next.hard > best.hard) best = next;
      if (best.hard >= hard) break;
    }
    return { house: best.house, solution: best.marks, hard: best.hard, steps: best.steps };
  }

  return { EMPTY, LAMP, CROSS, survey, isLit, isOpen, faults, isSolved, deduce, solve, shapeOf, createLevel };
});
