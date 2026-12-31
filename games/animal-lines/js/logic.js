/* A grid full of animals with lines to find in it. No drawing in here.
   A level has w * h cells, each with the number of an animal, and lines { animals, cells }. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ANIMALS = ['duck', 'frog', 'cat', 'ladybird', 'owl', 'fish', 'snail', 'butterfly', 'mole', 'hedgehog', 'bee', 'bird', 'mouse'];
  // Right, down, then slanting, then the same ones backwards.
  const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shapeOf(number) {
    const [w, h] = number < 4 ? [5, 6] : number < 10 ? [6, 7] : number < 20 ? [7, 8] : number < 35 ? [8, 9] : number < 60 ? [8, 10] : [9, 11];
    const easy = number % 5 === 0 ? 1 : 0; // now and then a quieter one
    return {
      w, h,
      kinds: number < 10 ? 8 : number < 35 ? 9 : 8,
      dirs: number < 4 ? 2 : number < 12 ? 4 : 8,
      count: Math.min(9, 3 + Math.floor(number / 5)) - easy,
      long: number < 4 ? [3, 4] : number < 12 ? [3, 5] : number < 35 ? [3, 6] : [4, 7],
    };
  }

  /** The cells from one on in a direction, or null when it leaves the grid. */
  function run(w, h, from, [dx, dy], long) {
    const [x, y] = [from % w, Math.floor(from / w)];
    const [u, v] = [x + dx * (long - 1), y + dy * (long - 1)];
    if (u < 0 || v < 0 || u >= w || v >= h) return null;
    return Array.from({ length: long }, (_, i) => (y + dy * i) * w + x + dx * i);
  }
  /** Everywhere these animals stand in a line. */
  function places(grid, w, h, animals) {
    const list = [];
    for (let from = 0; from < w * h; from++) {
      if (grid[from] !== animals[0]) continue;
      for (const dir of DIRS) { const cells = run(w, h, from, dir, animals.length); if (cells && cells.every((c, i) => grid[c] === animals[i])) list.push(cells); }
    }
    return list;
  }

  function createLevel(number) {
    const { w, h, kinds, dirs, count, long } = shapeOf(number);
    const random = rng(number * 37 + 11);
    const int = (n) => Math.floor(random() * n);
    for (;;) {
      const set = ANIMALS.map((_, i) => [random(), i]).sort((a, b) => a[0] - b[0]).slice(0, kinds).map((e) => e[1]);
      const grid = new Array(w * h).fill(-1);
      const lines = [];
      const used = new Set();
      for (let tries = 0; tries < 900 && lines.length < count; tries++) {
        const n = long[0] + Math.round((long[1] - long[0]) * (count > 1 ? 1 - lines.length / (count - 1) : 0)); // long ones first
        const cells = run(w, h, int(w * h), DIRS[tries % 3 && dirs > 4 ? int(dirs) : (lines.length + tries) % dirs], n);
        if (!cells) continue;
        const shared = cells.filter((c) => used.has(c)).length;
        if (shared > 1) continue; // lines may cross, but not lie on each other
        const animals = cells.map((c) => (grid[c] >= 0 ? grid[c] : set[int(kinds)]));
        if (new Set(animals).size < Math.min(3, n) || animals.join() === animals.slice().reverse().join()) continue;
        cells.forEach((c, i) => { grid[c] = animals[i]; used.add(c); });
        lines.push({ animals, cells });
      }
      if (lines.length < count) continue;
      // Later some lines have a double that is wrong only at the end.
      if (number > 14) for (const line of lines) {
        const cells = run(w, h, int(w * h), DIRS[int(8)], line.animals.length);
        if (!cells || cells.some((c) => grid[c] >= 0)) continue;
        cells.forEach((c, i) => { if (i < cells.length - 1) grid[c] = line.animals[i]; });
      }
      for (let c = 0; c < w * h; c++) if (grid[c] < 0) grid[c] = set[int(kinds)];
      // Every line has to be there exactly once.
      for (let round = 0; round < 300; round++) {
        const more = lines.flatMap((line) => places(grid, w, h, line.animals).filter((cells) => cells[0] !== line.cells[0] || cells[1] !== line.cells[1]));
        if (!more.length) return { number, w, h, grid, lines: lines.sort((a, b) => a.animals.length - b.animals.length) };
        const free = more[0].filter((c) => !used.has(c));
        if (!free.length) break;
        grid[free[int(free.length)]] = set[int(kinds)];
      }
    }
  }

  /** The straight line from one cell towards another, as far as it goes: a list of cells. */
  function between(w, h, from, x, y) { // x, y may lie between cells
    const [dx, dy] = [x - (from % w), y - Math.floor(from / w)];
    const steps = Math.round(Math.max(Math.abs(dx), Math.abs(dy)));
    if (!steps) return [from];
    const turn = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    const dir = [Math.round(Math.cos((turn * Math.PI) / 4)), Math.round(Math.sin((turn * Math.PI) / 4))];
    for (let n = steps + 1; n > 1; n--) { const cells = run(w, h, from, dir, n); if (cells) return cells; }
    return [from];
  }

  /** Which line these cells are, from either end, or -1. */
  function match(level, cells) {
    const [a, b] = [cells.join(), cells.slice().reverse().join()];
    return level.lines.findIndex((line) => { const c = line.cells.join(); return c === a || c === b; });
  }

  return { ANIMALS, createLevel, places, between, match };
});
