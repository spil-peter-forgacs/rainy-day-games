/*
 * Rainy Rails rules, level generator and reasoning. No DOM access, so it also runs in Node.
 *
 * The land is a flat array of cells, row by row. Track is stored as links between cells:
 * cell i has link 2i to its right and 2i + 1 downwards. Two more links lead out of the land:
 * the entrance on the left (2n) and the exit at the bottom (2n + 1).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Fixed facts about a land of this size with this entrance row and exit column. */
  function makeLand(cols, rows, enter, leave) {
    const n = cols * rows;
    const ENTRANCE = 2 * n;
    const EXIT = 2 * n + 1;
    const ends = new Map(); // link -> the cells it joins
    const linksOf = Array.from({ length: n }, () => []);
    const add = (link, ...cells) => { ends.set(link, cells); for (const c of cells) linksOf[c].push(link); };
    for (let i = 0; i < n; i++) {
      if (i % cols < cols - 1) add(2 * i, i, i + 1);
      if (i < n - cols) add(2 * i + 1, i, i + cols);
    }
    add(ENTRANCE, enter * cols);
    add(EXIT, n - cols + leave);
    const lines = []; // every column, then every row
    for (let x = 0; x < cols; x++) lines.push(Array.from({ length: rows }, (_, y) => y * cols + x));
    for (let y = 0; y < rows; y++) lines.push(Array.from({ length: cols }, (_, x) => y * cols + x));
    return { cols, rows, n, enter, leave, ENTRANCE, EXIT, ends, linksOf, lines, links: [...ends.keys()] };
  }

  /** The link between two cells that lie side by side, or -1. */
  function linkBetween(land, a, b) {
    const low = Math.min(a, b);
    const d = Math.abs(a - b);
    if (d === land.cols) return 2 * low + 1;
    return d === 1 && Math.floor(a / land.cols) === Math.floor(b / land.cols) ? 2 * low : -1;
  }

  /* ---------- Reasoning ---------- */

  // What is known: links and cells are 0 unknown, 1 track, -1 no track.
  const blank = (land) => ({ link: new Int8Array(2 * land.n + 2), cell: new Int8Array(land.n) });
  const copy = (known) => ({ link: known.link.slice(), cell: known.cell.slice() });

  const WHY = {
    lineFull: 'This line already has all its track',
    lineNeeds: 'This line needs track in every open place',
    through: 'A line has to come in and go out',
    noRoom: 'There is no way in and out here',
    twoOnly: 'A piece of track has only two ends',
    loop: 'Track here would close a loop',
    early: 'This would finish the line too early',
    given: 'This is the only way that works out',
  };

  /**
   * Applies the simple rules. Returns false on a contradiction. With `once` it stops after
   * the first new fact, which is then in `known.step`.
   */
  function reason(land, counts, known, once = false) {
    const { link, cell } = known;
    let changed = true;
    let broken = false;
    let stop = false;
    known.step = null;

    const set = (list, index, value, why, line) => {
      if (list[index] === value) return;
      if (list[index]) { broken = true; return; }
      list[index] = value;
      changed = true;
      if (once && !known.step) {
        known.step = list === cell ? { cell: index, value, why: WHY[why], line } : { link: index, value, why: WHY[why], line };
        stop = true;
      }
    };
    const halt = () => broken || stop;

    while (changed && !halt()) {
      changed = false;
      for (let l = 0; l < land.lines.length && !halt(); l++) {
        const line = land.lines[l];
        let track = 0;
        let open = 0;
        for (const c of line) { if (cell[c] > 0) track++; else if (!cell[c]) open++; }
        if (track > counts[l] || track + open < counts[l]) return false;
        if (!open) continue;
        if (track === counts[l]) { for (const c of line) if (!cell[c]) { set(cell, c, -1, 'lineFull', l); if (halt()) break; } }
        else if (track + open === counts[l]) { for (const c of line) if (!cell[c]) { set(cell, c, 1, 'lineNeeds', l); if (halt()) break; } }
      }
      for (let c = 0; c < land.n && !halt(); c++) {
        const links = land.linksOf[c];
        let on = 0;
        let open = 0;
        for (const k of links) { if (link[k] > 0) on++; else if (!link[k]) open++; }
        if (on > 2) return false;
        if (on) set(cell, c, 1, 'through');
        if (cell[c] < 0) { for (const k of links) set(link, k, -1, 'noRoom'); continue; }
        if (on === 2) { for (const k of links) if (!link[k]) { set(link, k, -1, 'twoOnly'); if (halt()) break; } }
        else if (on + open < 2) { set(cell, c, -1, 'noRoom'); }
        else if (cell[c] > 0 && on + open === 2) { for (const k of links) if (!link[k]) { set(link, k, 1, 'through'); if (halt()) break; } }
      }
      if (halt()) break;

      // Follow the pieces of line that are there, to keep them from closing or ending early.
      const part = new Int32Array(land.n).fill(-1);
      const size = [];
      for (let c = 0; c < land.n; c++) {
        if (part[c] >= 0 || cell[c] <= 0) continue;
        const id = size.length;
        const queue = [c];
        part[c] = id;
        let links = 0;
        for (const at of queue) {
          for (const k of land.linksOf[at]) {
            if (link[k] <= 0) continue;
            links++;
            for (const to of land.ends.get(k)) if (part[to] < 0) { part[to] = id; queue.push(to); }
          }
        }
        size.push(queue.length);
        // Links inside are counted twice; as many links as cells means a closed loop.
        const outside = (queue.includes(land.ends.get(land.ENTRANCE)[0]) && link[land.ENTRANCE] > 0)
          + (queue.includes(land.ends.get(land.EXIT)[0]) && link[land.EXIT] > 0);
        if ((links - outside) / 2 >= queue.length) return false;
      }
      const first = part[land.ends.get(land.ENTRANCE)[0]];
      const final = part[land.ends.get(land.EXIT)[0]];
      const total = counts.slice(land.cols).reduce((a, b) => a + b, 0);
      if (first >= 0 && first === final && size[first] !== total) return false;
      for (const k of land.links) {
        if (link[k] || halt()) continue;
        const [a, b] = land.ends.get(k);
        if (b === undefined || part[a] < 0 || part[b] < 0) continue;
        if (part[a] === part[b]) set(link, k, -1, 'loop');
        else if (((part[a] === first && part[b] === final) || (part[a] === final && part[b] === first))
          && size[part[a]] + size[part[b]] !== total) set(link, k, -1, 'early');
      }
    }
    return !broken;
  }

  const isComplete = (land, known) => land.links.every((k) => known.link[k]);

  /** Tries both sides of every open link and keeps what does not lead to a contradiction. */
  function lookAhead(land, counts, known) {
    for (const k of land.links) {
      if (known.link[k]) continue;
      for (const value of [1, -1]) {
        const trial = copy(known);
        trial.link[k] = value;
        if (reason(land, counts, trial)) continue;
        known.link[k] = -value;
        return { link: k, value: -value, why: WHY.given };
      }
    }
    return null;
  }

  /** Solves by reasoning alone. Returns the number of look-aheads it took, or -1. */
  function solve(land, counts, known, maxLooks) {
    let looks = 0;
    for (;;) {
      if (!reason(land, counts, known)) return -1;
      if (isComplete(land, known)) return looks;
      if (looks >= maxLooks || !lookAhead(land, counts, known)) return -1;
      looks++;
    }
  }

  /* ---------- Levels ---------- */

  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // [first level, columns, rows, look-aheads the reasoning may need]
  const CURVE = [
    [1, 4, 4, 0], [3, 5, 5, 0], [6, 6, 6, 0], [11, 6, 7, 0], [16, 7, 7, 1], [23, 7, 8, 2], [32, 7, 9, 3], [45, 8, 9, 4], [65, 8, 10, 6],
  ];

  function shapeOf(level) {
    let shape = CURVE[0];
    for (const row of CURVE) if (level >= row[0]) shape = row;
    return { cols: shape[1], rows: shape[2], looks: shape[3] };
  }

  /** A winding line from the entrance to the exit: a short one that keeps getting detours. */
  function windingLine(land, random) {
    const { cols, rows, n } = land;
    const pick = (k) => Math.floor(random() * k);
    let path = [];
    for (let x = 0; x <= land.leave; x++) path.push(land.enter * cols + x);
    for (let y = land.enter + 1; y < rows; y++) path.push(y * cols + land.leave);
    const used = new Set(path);
    const goal = Math.round(n * (0.5 + random() * 0.14));
    for (let tries = 0; path.length < goal && tries < 600; tries++) {
      const i = pick(path.length - 1);
      const a = path[i];
      const b = path[i + 1];
      const sideways = Math.abs(a - b) === cols;
      const step = (sideways ? 1 : cols) * (random() < 0.5 ? 1 : -1);
      const [c, d] = [a + step, b + step];
      if (c < 0 || d < 0 || c >= n || d >= n || used.has(c) || used.has(d)) continue;
      if (sideways && Math.floor(c / cols) !== Math.floor(a / cols)) continue;
      path.splice(i + 1, 0, c, d);
      used.add(c);
      used.add(d);
    }
    return path.length >= goal ? path : null;
  }

  /**
   * Same level number, same puzzle, on every device. It can be solved by reasoning, without
   * guessing, so there is exactly one solution. `given` lists the cells shown at the start.
   */
  function createLevel(level) {
    const { cols, rows, looks } = shapeOf(level);
    for (let attempt = 0; ; attempt++) {
      const random = rng(level * 7919 + attempt * 104729);
      const land = makeLand(cols, rows, Math.floor(random() * (rows - 1)), 1 + Math.floor(random() * (cols - 1)));
      const path = windingLine(land, random);
      if (!path) continue;
      const solution = new Set([land.ENTRANCE, land.EXIT]);
      for (let i = 1; i < path.length; i++) solution.add(linkBetween(land, path[i - 1], path[i]));
      const on = new Set(path);
      const counts = land.lines.map((line) => line.filter((c) => on.has(c)).length);

      // Start with only the two ends, and show one more piece each time the reasoning gets stuck.
      const given = new Set([path[0], path[path.length - 1]]);
      const spare = path.slice(1, -1).sort((a, b) => ((a * 7919) % 101) - ((b * 7919) % 101));
      const start = () => {
        const known = blank(land);
        for (const c of given) for (const k of land.linksOf[c]) known.link[k] = solution.has(k) ? 1 : -1;
        return known;
      };
      let used = solve(land, counts, start(), looks);
      while (used < 0 && spare.length && given.size < 3 + (cols * rows) / 12) {
        given.add(spare.splice(Math.floor(random() * spare.length), 1)[0]);
        used = solve(land, counts, start(), looks);
      }
      if (used < 0) continue;
      return { land, counts, given: [...given], solution: [...solution], path, looks: used };
    }
  }

  /* ---------- The player's drawing ---------- */

  /** Track in every line, counting cells with a link or a "track here" mark. */
  const lineCounts = (land, links, marks) => land.lines.map((line) =>
    line.filter((c) => marks[c] === 1 || land.linksOf[c].some((k) => links.has(k))).length);

  const isSolved = (level, links) => links.size === level.solution.length && level.solution.every((k) => links.has(k));

  /**
   * The next thing the player can know. First points out a mistake; otherwise returns
   * { link or cell, value, why, line }.
   */
  function nextStep(level, links, marks) {
    const { land, counts } = level;
    const right = new Set(level.solution);
    const onLine = new Set(level.path);
    for (const k of links) if (!right.has(k)) return { link: k, value: -1, wrong: true, why: 'This piece of track is not right' };
    for (let c = 0; c < land.n; c++) {
      if (marks[c] && (marks[c] === 1) !== onLine.has(c)) return { cell: c, value: 0, wrong: true, why: 'This mark is not right' };
    }
    const known = blank(land);
    for (const c of level.given) for (const k of land.linksOf[c]) known.link[k] = right.has(k) ? 1 : -1;
    for (const k of links) known.link[k] = 1;
    marks.forEach((mark, c) => { if (mark) known.cell[c] = mark; });
    for (;;) {
      if (!reason(land, counts, known, true)) return null;
      const step = known.step || lookAhead(land, counts, known);
      if (!step) return null;
      // Links without track cannot be drawn, so they are only useful for further reasoning.
      if (step.link !== undefined && step.value < 0) continue;
      if (step.cell !== undefined && step.value > 0 && land.linksOf[step.cell].some((k) => links.has(k))) continue;
      if (step.link !== undefined && links.has(step.link)) continue;
      return step;
    }
  }

  return { makeLand, linkBetween, blank, reason, solve, shapeOf, createLevel, lineCounts, isSolved, nextStep };
});
