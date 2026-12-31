/*
 * Rules and solver of Picture Logic, without any drawing.
 *
 * Every row and column tells how long its groups of filled cells are, in order. Cells are EMPTY
 * (not known yet), FULL or CROSS (surely not filled). All puzzles can be solved by looking at one
 * line at a time, so there is never a need to guess.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pictures.js'));
  else root.Logic = factory(root.PICTURES);
})(typeof self !== 'undefined' ? self : this, function (PICTURES) {
  'use strict';

  const [EMPTY, FULL, CROSS] = [0, 1, 2];
  const LAST = PICTURES.length;

  /** Level 1 to LAST; after that they come again, turned round. */
  function createLevel(number) {
    const turned = Math.floor((number - 1) / LAST) % 2 === 1;
    const [thing, w, text, box] = PICTURES[(number - 1) % LAST];
    const h = text.length / w;
    let goal = Array.from(text, (c) => c === '#');
    if (turned) goal = goal.map((_, i) => goal[Math.floor(i / w) * w + w - 1 - (i % w)]);
    const lines = [];
    for (let y = 0; y < h; y++) lines.push(Array.from({ length: w }, (_, x) => y * w + x));
    for (let x = 0; x < w; x++) lines.push(Array.from({ length: h }, (_, y) => y * w + x));
    const clues = lines.map((line) => cluesOf(line.map((c) => goal[c])));
    return { number, thing, box, turned, w, h, goal, lines, clues };
  }

  /** Lengths of the groups in a line of true and false. */
  function cluesOf(line) {
    const list = [];
    let n = 0;
    for (const full of [...line, false]) { if (full) n++; else if (n) { list.push(n); n = 0; } }
    return list;
  }

  /** Everything that is certain about one line: its cells with more of them known, or null when it can't be right. */
  function reason(cells, clue) {
    const n = cells.length;
    const m = clue.length;
    // from the left: can the first i cells hold the first k groups?
    const fits = (line, groups) => {
      const can = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
      can[0][0] = 1;
      for (let i = 1; i <= n; i++) {
        for (let k = 0; k <= m; k++) {
          if (line[i - 1] !== FULL && can[i - 1][k]) { can[i][k] = 1; continue; }
          if (!k) continue;
          const g = groups[k - 1];
          if (i < g) continue;
          let free = true;
          for (let j = i - g; j < i && free; j++) free = line[j] !== CROSS;
          if (!free) continue;
          if (i === g) can[i][k] = k === 1 ? 1 : 0;
          else can[i][k] = line[i - g - 1] !== FULL && can[i - g - 1][k - 1] ? 1 : 0;
        }
      }
      return can;
    };
    const before = fits(cells, clue);
    if (!before[n][m]) return null;
    const after = fits(cells.slice().reverse(), clue.slice().reverse());
    const maybeFull = new Uint8Array(n);
    const maybeEmpty = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (cells[i] !== FULL) for (let k = 0; k <= m; k++) if (before[i][k] && after[n - i - 1][m - k]) maybeEmpty[i] = 1;
    }
    for (let k = 0; k < m; k++) {
      const g = clue[k];
      for (let s = 0; s + g <= n; s++) {
        const e = s + g;
        let fine = true;
        for (let j = s; j < e && fine; j++) fine = cells[j] !== CROSS;
        if (!fine) continue;
        const front = s === 0 ? k === 0 : cells[s - 1] !== FULL && before[s - 1][k];
        const back = e === n ? k === m - 1 : cells[e] !== FULL && after[n - e - 1][m - k - 1];
        if (front && back) for (let j = s; j < e; j++) maybeFull[j] = 1;
      }
    }
    return cells.map((c, i) => c || (maybeFull[i] && !maybeEmpty[i] ? FULL : !maybeFull[i] && maybeEmpty[i] ? CROSS : EMPTY));
  }

  /** Solves line by line. Returns { cells, rounds }; cells may still have EMPTY ones when that is not enough. */
  function solve({ w, h, lines, clues }, start) {
    const cells = start ? start.slice() : new Array(w * h).fill(EMPTY);
    let rounds = 0;
    for (let changed = true; changed;) {
      changed = false;
      rounds++;
      for (let l = 0; l < lines.length; l++) {
        const next = reason(lines[l].map((c) => cells[c]), clues[l]);
        if (!next) return null;
        lines[l].forEach((c, i) => { if (cells[c] !== next[i]) { cells[c] = next[i]; changed = true; } });
      }
    }
    return { cells, rounds };
  }

  const isDone = ({ goal }, cells) => goal.every((full, c) => full === (cells[c] === FULL));
  /** Cells that are certainly wrong. */
  const mistakes = ({ goal }, cells) => cells.map((d, c) => ((d === FULL && !goal[c]) || (d === CROSS && goal[c]) ? c : -1)).filter((c) => c >= 0);
  const lineDone = ({ lines, clues }, cells, l) => cluesOf(lines[l].map((c) => cells[c] === FULL)).join() === clues[l].join();

  /** The line that tells most right now, and what it tells: { line, cells: [[cell, FULL or CROSS]] }. */
  function hint({ lines, clues }, cells) {
    let best = null;
    lines.forEach((line, l) => {
      const now = line.map((c) => cells[c]);
      const next = reason(now, clues[l]);
      if (!next) return;
      const fresh = line.map((c, i) => [c, next[i]]).filter(([, d], i) => d && !now[i]);
      const full = fresh.filter(([, d]) => d === FULL).length;
      const value = full * 3 + fresh.length;
      if (fresh.length && (!best || value > best.value)) best = { line: l, cells: fresh, value };
    });
    return best;
  }

  return { EMPTY, FULL, CROSS, LAST, createLevel, cluesOf, reason, solve, isDone, mistakes, lineDone, hint };
});
