/*
 * Sudoku generator and reasoning. No DOM access, so it also runs in Node.
 *
 * A grid is a flat array of n x n digits, 0 for empty. Candidates are bit masks: bit v - 1
 * is set while v is still possible. A layout says which box every cell belongs to, so boxes
 * can have any shape.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const bit = (v) => 1 << (v - 1);
  const digits = (mask) => { const list = []; for (let v = 1; mask; v++, mask >>= 1) if (mask & 1) list.push(v); return list; };
  const size = (mask) => { let n = 0; for (; mask; mask &= mask - 1) n++; return n; };

  /** Units are the rows, then the columns, then the boxes. */
  function makeLayout(n, boxes) {
    const units = [];
    const all = [...Array(n * n).keys()];
    for (let i = 0; i < n; i++) units.push(all.filter((c) => Math.floor(c / n) === i));
    for (let i = 0; i < n; i++) units.push(all.filter((c) => c % n === i));
    for (let i = 0; i < n; i++) units.push(all.filter((c) => boxes[c] === i));
    const unitsOf = all.map((c) => units.map((_, u) => u).filter((u) => units[u].includes(c)));
    const peers = all.map((c) => [...new Set(unitsOf[c].flatMap((u) => units[u]))].filter((p) => p !== c));
    return { n, boxes, units, unitsOf, peers };
  }

  const kindOf = (layout, u) => ['row', 'column', 'box'][Math.floor(u / layout.n)];

  /* ---------- Reasoning ---------- */

  function candidates(layout, grid) {
    const full = (1 << layout.n) - 1;
    return grid.map((value, c) => (value ? 0 : layout.peers[c].reduce((mask, p) => (grid[p] ? mask & ~bit(grid[p]) : mask), full)));
  }

  function place(layout, grid, cand, cell, value) {
    grid[cell] = value;
    cand[cell] = 0;
    for (const p of layout.peers[cell]) cand[p] &= ~bit(value);
  }

  /**
   * The easiest next step. Either { cell, value, unit?, why, level: 1 } or, for the harder
   * tricks, { remove: [[cell, mask]], cells, why, level } which only rules things out.
   */
  function nextStep(layout, grid, cand, maxLevel) {
    const { n, units, unitsOf } = layout;
    // A digit with one place left in a unit. Boxes first, because people see those best.
    for (let i = 0; i < units.length; i++) {
      const u = (i + 2 * n) % units.length;
      let once = 0;
      let more = 0;
      for (const c of units[u]) { more |= once & cand[c]; once |= cand[c]; }
      once &= ~more;
      if (once) {
        const value = digits(once)[0];
        const cell = units[u].find((c) => cand[c] & bit(value));
        return { cell, value, unit: u, level: 1, why: `This is the only place for ${value} in this ${kindOf(layout, u)}` };
      }
    }
    for (let c = 0; c < cand.length; c++) {
      if (!grid[c] && size(cand[c]) === 1) {
        const [value] = digits(cand[c]);
        return { cell: c, value, level: 1, why: `Only ${value} fits here, the others are taken` };
      }
    }
    if (maxLevel < 2) return null;

    // All places for a digit in one unit lie in a second unit too: it is gone from the rest of that.
    for (let u = 0; u < units.length; u++) {
      for (let v = 1; v <= n; v++) {
        const cells = units[u].filter((c) => cand[c] & bit(v));
        if (cells.length < 2 || cells.length > 3) continue;
        for (const w of unitsOf[cells[0]]) {
          if (w === u || !cells.every((c) => units[w].includes(c))) continue;
          const remove = units[w].filter((c) => cand[c] & bit(v) && !cells.includes(c)).map((c) => [c, bit(v)]);
          if (remove.length) return { remove, cells, level: 2, why: `In this ${kindOf(layout, u)}, ${v} has to be in one of these cells` };
        }
      }
    }
    if (maxLevel < 3) return null;

    for (const k of maxLevel > 3 ? [2, 3] : [2]) {
      for (let u = 0; u < units.length; u++) {
        const open = units[u].filter((c) => cand[c]);
        if (open.length <= k) continue;
        // k cells that share k digits keep those for themselves.
        for (const group of choose(open.filter((c) => size(cand[c]) <= k), k)) {
          const mask = group.reduce((m, c) => m | cand[c], 0);
          if (size(mask) !== k) continue;
          const remove = open.filter((c) => !group.includes(c) && cand[c] & mask).map((c) => [c, mask]);
          if (remove.length) return { remove, cells: group, level: k + 1, why: `${listing(digits(mask))} belong to these ${k === 2 ? 'two' : 'three'} cells` };
        }
        // k digits that share k cells push everything else out of them.
        const present = digits(open.reduce((m, c) => m | cand[c], 0));
        for (const group of choose(present, k)) {
          const mask = group.reduce((m, v) => m | bit(v), 0);
          const cells = open.filter((c) => cand[c] & mask);
          if (cells.length !== k) continue;
          const remove = cells.filter((c) => cand[c] & ~mask).map((c) => [c, cand[c] & ~mask]);
          if (remove.length) return { remove, cells, level: k + 1, why: `${listing(group)} can only go in these ${k === 2 ? 'two' : 'three'} cells` };
        }
      }
    }
    if (maxLevel < 4) return null;

    // A digit with the same two places in two rows is gone from the rest of those columns.
    for (const [from, to] of [[0, n], [n, 0]]) {
      for (let v = 1; v <= n; v++) {
        const pairs = [];
        for (let i = 0; i < n; i++) {
          const spots = units[from + i].map((c, at) => (cand[c] & bit(v) ? at : -1)).filter((at) => at >= 0);
          if (spots.length === 2) pairs.push([i, spots]);
        }
        for (const [[a, s], [b, t]] of choose(pairs, 2)) {
          if (s[0] !== t[0] || s[1] !== t[1]) continue;
          const cells = [units[from + a][s[0]], units[from + a][s[1]], units[from + b][s[0]], units[from + b][s[1]]];
          const remove = s.flatMap((at) => units[to + at]).filter((c) => cand[c] & bit(v) && !cells.includes(c)).map((c) => [c, bit(v)]);
          if (remove.length) return { remove, cells, level: 4, why: `${v} has to be in two opposite corners of these four cells` };
        }
      }
    }
    return null;
  }

  const listing = (list) => `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;

  function choose(list, k) {
    if (k === 0) return [[]];
    return list.flatMap((item, i) => choose(list.slice(i + 1), k - 1).map((rest) => [item, ...rest]));
  }

  /** Solves by reasoning. Returns the solution and the hardest level needed, or null. */
  function solve(layout, start, maxLevel = 4) {
    const grid = start.slice();
    const cand = candidates(layout, grid);
    let hardest = 1;
    let tricks = 0;
    for (;;) {
      const step = nextStep(layout, grid, cand, maxLevel);
      if (!step) break;
      hardest = Math.max(hardest, step.level);
      if (step.remove) { tricks++; for (const [c, mask] of step.remove) cand[c] &= ~mask; }
      else place(layout, grid, cand, step.cell, step.value);
    }
    return grid.every(Boolean) ? { grid, hardest, tricks } : null;
  }

  /**
   * The next digit the player can find, with the reasoning that leads to it. `cells` are
   * worth a look, `why` says it in words.
   */
  function hint(layout, given) {
    const grid = given.slice();
    const cand = candidates(layout, grid);
    let trick = null;
    for (;;) {
      const step = nextStep(layout, grid, cand, 4);
      if (!step) return null;
      if (!step.remove) {
        if (!trick) return { ...step, cells: step.unit === undefined ? [] : layout.units[step.unit] };
        return { cell: step.cell, value: step.value, cells: trick.cells, why: `${trick.why}. That leaves ${step.value} here` };
      }
      trick = step;
      for (const [c, mask] of step.remove) cand[c] &= ~mask;
    }
  }

  /* ---------- Generator ---------- */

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

  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function squareBoxes(n) {
    const [w, h] = n === 6 ? [3, 2] : [3, 3];
    return Array.from({ length: n * n }, (_, c) => Math.floor(Math.floor(c / n) / h) * (n / w) + Math.floor((c % n) / w));
  }

  const beside = (n, c) => [c % n ? c - 1 : -1, c % n < n - 1 ? c + 1 : -1, c - n, c + n].filter((d) => d >= 0 && d < n * n);

  function holdsTogether(n, boxes, box) {
    const cells = [...boxes.keys()].filter((c) => boxes[c] === box);
    const seen = new Set([cells[0]]);
    const queue = [cells[0]];
    for (const c of queue) for (const d of beside(n, c)) if (boxes[d] === box && !seen.has(d)) { seen.add(d); queue.push(d); }
    return seen.size === cells.length;
  }

  /** Lets neighbouring boxes trade cells until they look like puddles. */
  function puddleBoxes(n, random) {
    const boxes = squareBoxes(n);
    const edge = (from, to) => [...boxes.keys()].filter((c) => boxes[c] === from && beside(n, c).some((d) => boxes[d] === to));
    const pick = (list) => list[Math.floor(random() * list.length)];
    for (let i = 0; i < n * 9; i++) {
      const c = Math.floor(random() * n * n);
      const a = boxes[c];
      const others = beside(n, c).map((d) => boxes[d]).filter((b) => b !== a);
      if (!others.length) continue;
      const b = pick(others);
      boxes[c] = b;
      const back = pick(edge(b, a).filter((d) => d !== c));
      if (back === undefined) { boxes[c] = a; continue; }
      boxes[back] = a;
      if (!holdsTogether(n, boxes, a) || !holdsTogether(n, boxes, b)) { boxes[back] = b; boxes[c] = a; }
    }
    return boxes;
  }

  /** A random full grid, always filling the cell with the fewest choices first. */
  function fillGrid(layout, random) {
    let nodes = 0;
    const search = (grid, cand) => {
      if (++nodes > 600) return null;
      let best = -1;
      for (let c = 0; c < grid.length; c++) {
        if (grid[c]) continue;
        const left = size(cand[c]);
        if (!left) return null;
        if (best < 0 || left < size(cand[best])) best = c;
      }
      if (best < 0) return grid;
      for (const v of shuffle(digits(cand[best]), random)) {
        const nextGrid = grid.slice();
        const nextCand = cand.slice();
        place(layout, nextGrid, nextCand, best, v);
        const done = search(nextGrid, nextCand);
        if (done) return done;
      }
      return null;
    };
    const empty = new Array(layout.n * layout.n).fill(0);
    return search(empty, candidates(layout, empty));
  }

  // [first level, size, hardest reasoning, digits shown at least]
  const CURVE = [
    [1, 6, 1, 20], [3, 6, 1, 16], [6, 6, 1, 12], [10, 9, 1, 44], [13, 9, 1, 38], [18, 9, 1, 33], [25, 9, 1, 28],
    [33, 9, 2, 27], [45, 9, 3, 26], [65, 9, 4, 24],
  ];
  const NAMES = ['', 'Gentle', 'Steady', 'Tricky', 'Fierce'];

  function shapeOf(level) {
    let shape = CURVE[0];
    for (const row of CURVE) if (level >= row[0]) shape = row;
    return { n: shape[1], hardest: shape[2], shown: shape[3], puddles: level > 3 && level % 3 === 0 };
  }

  /** One try at a puzzle for this level, or null. */
  function makePuzzle(level, attempt) {
    const { n, hardest, shown, puddles } = shapeOf(level);
    const random = rng(level * 7919 + attempt * 104729);
    const layout = makeLayout(n, puddles ? puddleBoxes(n, random) : squareBoxes(n));
    const solution = fillGrid(layout, random);
    if (!solution) return null;
    // Take digits away in pairs that mirror each other, as long as reasoning still gets there.
    const grid = solution.slice();
    let left = n * n;
    let result = { hardest: 1, tricks: 0 };
    for (const c of shuffle([...Array(Math.ceil((n * n) / 2)).keys()], random)) {
      const pair = [...new Set([c, n * n - 1 - c])];
      if (left - pair.length < shown) continue;
      const kept = pair.map((p) => grid[p]);
      for (const p of pair) grid[p] = 0;
      const solved = solve(layout, grid, hardest);
      if (solved) { left -= pair.length; result = solved; } else pair.forEach((p, i) => { grid[p] = kept[i]; });
    }
    return { layout, grid, solution, hardest: result.hardest, puddles, name: NAMES[result.hardest], tricks: result.tricks };
  }

  // For the levels from FIRST_PICK on: the first try that really needs the intended reasoning.
  const FIRST_PICK = 33;
  const PICKS = ('2 5 9 e b c 15 j f 3 1 i 2g 0 4 w m 8 4 0 7 2g w 7 2n k c c 2n j 1m g 3 8 0 2w 2e m 1u 1t 1w 1p 1s'
    + ' 15 7 2p 1j 1v 2g 13 c 3 2k e 23 31 k 9 23 1u 1l 10 y 2p 1y 1k 1n 35 1x 3 1h 2e 4 1p 1f 2o 2d 2e 35'
    + ' 2g 2m 1 25 c 2k 1e 11 2z 38 2a 8 2u 2f 10 2p i s 20 2z 3 2u 2c 27 1c 1h 1l 2j c 2o 9 0 16 36 2s d m'
    + ' 9 1j 2r 2w 1 1a 1p l 28 1r 1u 1e 16 e 1q z 1m o 20 1 2w 10 l 11 1f a 2b 13 1p 15 2 13 1r 7 9 13 j 18'
    + ' b 33 27 x j 1g x 1o 2d 1h 2e i 1b v 2y 1w 16 g w 1 1v 1d 2r 1v 1a 1a f i s 2h 1d 1w r 1o 28 2o 2w 21'
    + ' 34 19 v 1 20 3b 31 1u u 35 c k 2p 1b 24 1v 1s 1h 2h q 1l y d 5 2f 8 2q 1z 34 37 t 28 1k 2d 20 k k 1k').split(' ').map((s) => parseInt(s, 36));

  /**
   * Same level number, same puzzle, on every device. Reasoning alone solves it, so there is
   * one solution and no need to guess.
   */
  function createLevel(level) {
    const pick = PICKS[level - FIRST_PICK];
    if (pick >= 0) return makePuzzle(level, pick);
    let best = null;
    for (let attempt = 0; attempt < 12 || !best; attempt++) {
      const puzzle = makePuzzle(level, attempt);
      if (!puzzle) continue;
      if (puzzle.hardest === shapeOf(level).hardest) return puzzle;
      if (!best || puzzle.hardest > best.hardest) best = puzzle;
    }
    return best;
  }

  return { bit, digits, makeLayout, squareBoxes, candidates, solve, hint, shapeOf, makePuzzle, createLevel };
});
