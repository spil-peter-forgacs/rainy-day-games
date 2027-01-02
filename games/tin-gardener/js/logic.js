/*
 * The rules of Tin Gardener: a clockwork robot follows rows of commands through a garden and waters what it passes.
 *
 * A program is three rows (the plan and the recipes A and B) of commands. A command is two letters: what to do
 * (F forward, L left, R right, @ this row again from its start, A and B do a recipe) and when
 * (. always, r b y only on a red, blue or yellow stone, w only before a hedge, o only when the way is open).
 * An empty slot is ''.
 */
(function (root) {
  'use strict';

  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const WIDE = 9;
  const HIGH = 7;

  /* ---------- Following a program ---------- */

  const begin = (level) => ({ x: level.start[0], y: level.start[1], d: level.start[2], left: new Set(level.flowers), at: [[0, 0]], over: '', seen: new Set(), moves: 0 });
  const holds = (when, level, s) => {
    if (when === '.') return true;
    if (when === 'w' || when === 'o') return (level.cells[`${s.x + DIRS[s.d][0]},${s.y + DIRS[s.d][1]}`] === undefined) === (when === 'w');
    return level.cells[`${s.x},${s.y}`] === when;
  };

  /** Does what one command says. Changes `s` and returns what was to be seen. */
  function act(level, s, what) {
    if (what === 'L') s.d = (s.d + 3) % 4;
    else if (what === 'R') s.d = (s.d + 1) % 4;
    else if (what === 'F') {
      const [x, y] = [s.x + DIRS[s.d][0], s.y + DIRS[s.d][1]];
      if (level.cells[`${x},${y}`] === undefined) { s.over = 'bump'; return 'bump'; }
      s.x = x; s.y = y; s.moves++;
      if (s.left.delete(`${x},${y}`)) { s.seen.clear(); if (!s.left.size) s.over = 'won'; return 'water'; }
      return 'go';
    } else if (what === '@') s.at[s.at.length - 1][1] = 0;
    else s.at.push([what === 'A' ? 1 : 2, 0]);
    return what === 'L' || what === 'R' ? 'turn' : 'jump';
  }

  /** The next command: { row, slot, did }, where `did` is '' for a command whose time had not come. */
  function step(level, program, s) {
    while (s.at.length) {
      const top = s.at[s.at.length - 1];
      const row = program[top[0]];
      while (top[1] < row.length && !row[top[1]]) top[1]++;
      if (top[1] >= row.length) { s.at.pop(); continue; }
      const key = `${s.x},${s.y},${s.d},${s.at.join(';')}`;
      if (s.seen.has(key) || s.at.length > 60) { s.over = 'circles'; return null; }
      s.seen.add(key);
      const [r, i] = top;
      const [what, when] = row[i];
      top[1]++;
      if (!row.slice(top[1]).some(Boolean) && (what === 'A' || what === 'B') && holds(when, level, s)) s.at.pop(); // the last thing in a row: nothing to come back for
      return { row: r, slot: i, did: holds(when, level, s) ? act(level, s, what) : '' };
    }
    s.over = 'end';
    return null;
  }
  function run(level, program) {
    const s = begin(level);
    let steps = 0;
    while (!s.over && steps++ < 4000) step(level, program, s);
    return { won: s.over === 'won', over: s.over || 'circles', steps, s };
  }
  const size = (program) => program.reduce((n, row) => n + row.filter(Boolean).length, 0);

  /* ---------- The shortest program ---------- */

  /**
   * Writes the program while following it: a command is only chosen when the robot comes to it, and first
   * only when it counts, then what it does. Returns a program of at most `most` commands, or null;
   * `solve.gaveUp` tells whether the search was cut off.
   */
  function solve(level, most, budget = 2e6) {
    let nodes = 0;
    const whens = ['.'].concat(level.whens);
    const whats = [...level.words];
    solve.gaveUp = false;
    const copy = (s) => ({ ...s, left: new Set(s.left), at: s.at.map((a) => a.slice()), seen: new Set(s.seen) });
    function walk(s, rows, ends, used, limit) {
      if (++nodes > budget) { solve.gaveUp = true; return null; }
      for (;;) {
        if (!s.at.length) return null;
        const top = s.at[s.at.length - 1];
        const [r, i] = top;
        if (i >= level.slots[r] || ends[r] === i) { s.at.pop(); continue; }
        const slot = rows[r][i];
        if (!slot) {
          if (used < limit) {
            for (const when of whens) {
              const more = rows.map((row) => row.slice());
              more[r][i] = `?${when}`;
              const found = walk(copy(s), more, ends, used + 1, limit);
              if (found || solve.gaveUp) return found;
            }
          }
          if (!i && r) return null; // a recipe without anything in it
          const e = ends.slice();
          e[r] = i;
          ends = e;
          continue;
        }
        if (holds(slot[1], level, s)) {
          if (slot[0] === '?') {
            for (const what of whats) {
              if (what === '@' && i === 0) continue;
              if (what === 'B' && !rows[1].length && !rows[2].length && level.slots[1]) continue; // A comes first
              const before = i && rows[r][i - 1];
              if (before && before[1] === '.' && slot[1] === '.' && ((what === 'L' && before[0] === 'R') || (what === 'R' && 'LR'.includes(before[0])))) continue;
              const more = rows.map((row) => row.slice());
              more[r][i] = what + slot[1];
              const found = walk(copy(s), more, ends, used, limit);
              if (found || solve.gaveUp) return found;
            }
            return null;
          }
          const key = `${s.x},${s.y},${s.d},${s.at.join(';')}`;
          if (s.seen.has(key) || s.at.length > 12) return null;
          s.seen.add(key);
          top[1]++;
          act(level, s, slot[0]);
          if (s.over === 'won') return rows.map((row) => row.map((c) => (c[0] === '?' ? `F${c[1]}` : c)));
          if (s.over) return null;
        } else top[1]++;
      }
    }
    for (let limit = 1; limit <= most; limit++) {
      const found = walk(begin(level), [[], [], []], [-1, -1, -1], 0, limit);
      if (found) return found;
      if (solve.gaveUp) return null;
    }
    return null;
  }

  /* ---------- Gardens ---------- */

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** What may come in a garden: lengths of the rows, when-words, and how many stones the way has. */
  const KINDS = [
    { rows: [[4, 6]], whens: '', cells: [8, 16] }, // going round
    { rows: [[3, 5]], whens: 'r', cells: [9, 18] }, // one colour
    { rows: [[3, 5]], whens: 'w', cells: [9, 20] }, // hedges
    { rows: [[2, 4], [3, 4]], whens: '', cells: [10, 18] }, // a recipe
    { rows: [[4, 6]], whens: 'rb', cells: [12, 24] }, // two colours
    { rows: [[2, 4], [2, 4]], whens: 'r', cells: [12, 24] },
    { rows: [[2, 4], [3, 4]], whens: 'rw', cells: [14, 26] },
    { rows: [[2, 4], [2, 4]], whens: 'rb', cells: [14, 28] },
    { rows: [[2, 3], [2, 3], [2, 3]], whens: 'rb', cells: [14, 28] },
    { rows: [[2, 4], [2, 4], [2, 3]], whens: 'rbw', cells: [16, 32] },
  ];

  /** A random program makes its own garden: where the robot goes there is a path, and stones get their colours on the way. */
  function grow(seed, kind) {
    const random = rng(seed);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const between = ([a, b]) => a + Math.floor(random() * (b - a + 1));
    const whens = kind.whens.split('').flatMap((w) => (w === 'w' ? ['w', 'o'] : [w]));
    const calls = ['@'].concat(kind.rows.length > 1 ? ['A', 'A'] : [], kind.rows.length > 2 ? ['B', 'B'] : []);
    const program = [0, 1, 2].map((r) => (kind.rows[r] ? Array.from({ length: between(kind.rows[r]) }, (_, i) => {
      const what = random() < 0.3 && (i || r === 0) ? pick(calls) : pick(['F', 'F', 'L', 'R']);
      return (what === '@' && !i ? 'F' : what) + (whens.length && random() < 0.42 ? pick(whens) : '.');
    }) : []));
    const colours = whens.filter((w) => 'rby'.includes(w));
    const cells = {};
    const hedge = new Set();
    const box = [0, 0, 0, 0];
    const open = (x, y) => {
      const k = `${x},${y}`;
      if (cells[k] !== undefined) return true;
      const wide = Math.max(box[1], x) - Math.min(box[0], x) + 1;
      const high = Math.max(box[3], y) - Math.min(box[2], y) + 1;
      if (hedge.has(k) || wide > WIDE || high > HIGH) { hedge.add(k); return false; }
      return null;
    };
    const lay = (x, y) => {
      cells[`${x},${y}`] = colours.length && random() < 0.34 ? pick(colours) : '';
      box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); box[2] = Math.min(box[2], y); box[3] = Math.max(box[3], y);
    };
    lay(0, 0);
    const start = [0, 0, Math.floor(random() * 4)];
    const level = { cells, start, flowers: ['nowhere'] };
    const s = begin(level);
    const way = [];
    const want = between(kind.cells);
    for (let n = 0; n < 400 && !s.over && way.length < want; n++) {
      const top = s.at[s.at.length - 1];
      const c = top && program[top[0]][top[1]];
      if (c) {
        const [x, y] = [s.x + DIRS[s.d][0], s.y + DIRS[s.d][1]];
        if ((c[1] === 'w' || c[1] === 'o') && open(x, y) === null) { if (random() < 0.3) hedge.add(`${x},${y}`); else { lay(x, y); way.push(`${x},${y}`); } }
        if (c[0] === 'F' && holds(c[1], level, s) && open(x, y) === null) { lay(x, y); way.push(`${x},${y}`); }
      }
      step(level, program, s);
    }
    if (way.length < want) return null;
    // Only what the robot really reached is a place for flowers, and the last one grows where it came last.
    const trace = begin(level);
    const reached = [];
    for (let n = 0; n < 400 && !trace.over; n++) { step(level, program, trace); const k = `${trace.x},${trace.y}`; if (k !== '0,0' && !reached.includes(k)) reached.push(k); if (reached.length >= want) break; }
    if (reached.length < want - 1) return null;
    level.flowers = reached.filter((k, i) => i === reached.length - 1 || random() < 0.45);
    if (level.flowers.length < 3) return null;
    const shift = (k) => { const [x, y] = k.split(',').map(Number); return `${x - box[0]},${y - box[2]}`; };
    return {
      cells: Object.fromEntries(Object.entries(cells).map(([k, v]) => [shift(k), v])),
      start: [-box[0], -box[2], start[2]], flowers: level.flowers.map(shift),
      wide: box[1] - box[0] + 1, high: box[3] - box[2] + 1, whens, program,
    };
  }

  /** How many commands it takes to go there without repeating anything. */
  function byHand(level) {
    const s = begin(level);
    let n = 0;
    for (let i = 0; i < 4000 && !s.over; i++) { const e = step(level, level.program, s); if (e && (e.did === 'go' || e.did === 'water' || e.did === 'turn')) n++; }
    return n;
  }
  /** A good garden: the program does it, nothing in it is superfluous, and it is much shorter than walking by hand. */
  function good(level) {
    if (!level || !run(level, level.program).won) return false;
    if (byHand(level) < size(level.program) * 1.8 + 3) return false;
    for (let r = 0; r < 3; r++) for (let i = 0; i < level.program[r].length; i++) {
      const less = level.program.map((row) => row.slice());
      less[r][i] = '';
      if (run(level, less).won) return false;
      if (level.program[r][i][1] !== '.') { less[r][i] = `${level.program[r][i][0]}.`; if (run(level, less).won) return false; }
    }
    return level.whens.every((w) => !'rby'.includes(w) || level.program.some((row) => row.some((c) => c[1] === w)));
  }
  const room = (program, kind) => program.map((row, r) => (kind.rows[r] ? row.length + (row.length < 6 && r === 0 ? 1 : 0) : 0));

  /* The first gardens, drawn by hand. . stone, * flower, r b stones with a colour, R B with a flower; the robot is ^ > v <. */
  const DRAWN = [
    { map: ['>.*'], slots: [3, 0, 0], words: 'F', program: ['F. F.'], say: 'Tap Forward twice, then press Go' },
    { map: ['..*', '^  '], slots: [5, 0, 0], words: 'FLR', program: ['F. R. F. F.'], say: 'Turning is a command, too' },
    { map: ['*.*', '. .', '^ *'], slots: [8, 0, 0], words: 'FLR', program: ['F. F. R. F. F. R. F. F.'], say: 'The robot waters every flower it passes' },
    { map: ['>.*.*.*.*'], slots: [2, 0, 0], program: ['F. @.'], say: 'Only two slots! Again starts the row from the beginning' },
    { map: ['   .*', '  .* ', ' .*  ', '.*   ', '^    '], slots: [5, 0, 0], program: ['F. R. F. L. @.'], say: 'What comes again and again on this stair?' },
    { map: ['*..*', '.  .', '.  .', '^  *'], slots: [3, 0, 0], whens: 'w', program: ['Rw F. @.'], say: 'Before a hedge: choose Right, then the little hedge' },
    { map: ['r.*.r', '.   *', '*   .', '^  *r'], slots: [3, 0, 0], whens: 'r', program: ['F. Rr @.'], say: 'On a red stone: choose Right, then the red stone' },
    { map: ['  r.B', '  *  ', 'r.b  ', '*    ', '^    '], slots: [5, 0, 0], whens: 'rb', program: ['F. Rr Lb @.'], say: 'Red and blue can mean different things' },
    { map: ['>.*  ', '  *.*', '    *'], slots: [3, 4, 0], words: 'FLRA', program: ['A. L. A.', 'F. F. R. F.'], say: 'A recipe: write it once in row A, then use A as a command' },
  ];

  function draw(number) {
    const d = DRAWN[number - 1];
    const cells = {};
    const flowers = [];
    let start = null;
    d.map.forEach((line, y) => [...line].forEach((c, x) => {
      if (c === ' ') return;
      const k = `${x},${y}`;
      cells[k] = 'rby'.includes(c.toLowerCase()) ? c.toLowerCase() : '';
      if (c === '*' || 'RBY'.includes(c)) flowers.push(k);
      if ('^>v<'.includes(c)) start = [x, y, '^>v<'.indexOf(c)];
    }));
    const program = [0, 1, 2].map((r) => (d.program[r] ? d.program[r].split(' ') : []));
    return { cells, flowers, start, wide: Math.max(...d.map.map((l) => l.length)), high: d.map.length, whens: (d.whens || '').split('').flatMap((w) => (w === 'w' ? ['w', 'o'] : [w])), program, slots: d.slots, words: d.words || 'FLR@', say: d.say };
  }

  /* Gardens that grew from a random start and were found to have no shorter program: [kind, seed]. */
  const PICKS = [[1,243], [2,6978], [0,355], [3,12082], [1,274], [4,11096], [2,1401], [3,26323], [5,4916], [1,289], [4,4077], [3,18144], [6,1954], [5,40543], [2,6494], [4,5306], [7,65777], [3,24033], [5,24228], [6,372637], [0,1494], [7,228274], [4,7441], [5,9123], [8,10218], [6,324019], [3,25149], [7,91067], [5,40402], [9,2651579], [6,344783], [8,710384], [4,11341], [7,502], [5,3195], [6,507419], [9,1709583], [8,986129], [7,127876], [5,17400], [6,73265], [9,2424899], [7,162514], [8,1166481], [5,4063], [6,474287], [7,61266], [9,1876943], [8,118872], [6,601664], [9,1736599]];

  function dress(level, k) {
    level.slots = room(level.program, KINDS[k]);
    level.words = 'FLR@' + 'AB'.slice(0, KINDS[k].rows.length - 1);
    return level;
  }
  const cache = new Map();
  function createLevel(number) {
    if (cache.has(number)) return cache.get(number);
    let level = null;
    if (number <= DRAWN.length) level = draw(number);
    else if (number <= DRAWN.length + PICKS.length) { const [k, seed] = PICKS[number - DRAWN.length - 1]; level = dress(grow(seed, KINDS[k]), k); }
    else {
      const k = 3 + (number % 5);
      for (let seed = number * 100003; !good(level); seed++) level = grow(seed, KINDS[k]);
      dress(level, k);
    }
    level.level = number;
    level.target = size(level.program);
    level.proven = number <= DRAWN.length + PICKS.length;
    cache.set(number, level);
    return level;
  }

  const api = { createLevel, PICKS, dress, DIRS, KINDS, DRAWN, WIDE, HIGH, begin, holds, step, run, size, solve, grow, good, byHand, room, draw, rng };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
