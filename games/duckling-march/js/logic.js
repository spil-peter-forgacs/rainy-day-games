/*
 * Rules, solver and levels of Duckling March, without any drawing.
 *
 * All ducklings step together. The grumpy one steps the opposite way. Hedges and standing
 * ducklings block the way, mud holds a duckling for one step, a drain swallows it.
 * A duckling is a number: cell + (stuck in mud ? size * size : 0), or HOME once in the pond.
 * The grumpy one, if there is one, is always the last in the list.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [GRASS, HEDGE, DRAIN, MUD, POND] = [0, 1, 2, 3, 4];
  const HOME = -1;
  const LOST = -2;
  const DIRS = ['up', 'right', 'down', 'left'];
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const LIMIT = 60000; // positions the solver may look at

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Cell next to this one, or -1 outside the garden. */
  function beside(size, cell, dir) {
    const x = (cell % size) + DX[dir];
    const y = Math.floor(cell / size) + DY[dir];
    return x < 0 || y < 0 || x >= size || y >= size ? -1 : y * size + x;
  }

  /** One step for everyone. Returns the new list, or null when nothing changes. */
  function step({ size, cells, grumpy }, ducks, dir) {
    const n = size * size;
    const last = ducks.length - 1;
    const now = ducks.map((d) => (d < 0 ? d : d % n));
    const goal = ducks.map((d, i) => {
      if (d < 0) return d;
      if (d >= n) return now[i]; // pulls its feet out of the mud
      const to = beside(size, now[i], grumpy && i === last ? (dir + 2) % 4 : dir);
      return to < 0 || cells[to] === HEDGE ? now[i] : to;
    });
    for (let again = true; again;) { // whoever stands still can block the next one
      again = false;
      for (let i = 0; i <= last; i++) {
        if (goal[i] < 0 || goal[i] === now[i] || cells[goal[i]] === POND) continue;
        for (let j = 0; j <= last; j++) {
          if (j === i || now[j] < 0) continue;
          if (goal[j] === goal[i] || (goal[i] === now[j] && goal[j] === now[i])) {
            if (goal[j] !== now[j] && goal[j] === goal[i]) goal[j] = now[j];
            goal[i] = now[i];
            again = true;
            break;
          }
        }
      }
    }
    let changed = false;
    const next = ducks.map((d, i) => {
      if (d < 0) return d;
      let to = goal[i];
      if (to !== now[i]) {
        if (cells[to] === POND) to = HOME;
        else if (cells[to] === DRAIN) to = LOST;
        else if (cells[to] === MUD) to += n;
      }
      if (to !== d) changed = true;
      return to;
    });
    return changed ? next : null;
  }

  const isHome = (ducks) => ducks.every((d) => d === HOME);
  const isLost = (ducks) => ducks.includes(LOST);
  // In a garden with a crowd, `need` ducklings are enough.
  const count = (ducks, what) => ducks.reduce((n, d) => n + (d === what), 0);
  const isWon = ({ need }, ducks) => (need ? count(ducks, HOME) >= need : isHome(ducks));
  const isOver = ({ need }, ducks) => (need ? count(ducks, LOST) > ducks.length - need : isLost(ducks));

  /** Ducklings that look the same are interchangeable, so sort them for a compact key. */
  function keyOf(garden, ducks) {
    const plain = garden.grumpy ? ducks.slice(0, -1) : ducks.slice();
    plain.sort((a, b) => a - b);
    let key = garden.grumpy ? ducks[ducks.length - 1] + 1 : 0;
    for (const d of plain) key = key * 129 + d + 1;
    return key;
  }

  /** Shortest way home as a list of directions, or null. */
  function solve(garden, ducks, limit = LIMIT) {
    if (garden.need) return solveCrowd(garden, ducks);
    if (isLost(ducks)) return null;
    if (isHome(ducks)) return [];
    const seen = new Set([keyOf(garden, ducks)]);
    const queue = [ducks];
    const from = [-1];
    const by = [-1];
    for (let i = 0; i < queue.length && queue.length < limit; i++) {
      for (let dir = 0; dir < 4; dir++) {
        const next = step(garden, queue[i], dir);
        if (!next || isLost(next)) continue;
        const key = keyOf(garden, next);
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push(next);
        from.push(i);
        by.push(dir);
        if (!isHome(next)) continue;
        const way = [];
        for (let k = queue.length - 1; k > 0; k = from[k]) way.push(by[k]);
        return way.reverse();
      }
    }
    return null;
  }

  /** Steps from every cell to the pond for one duckling alone. */
  function distances({ size, cells }) {
    const far = cells.map((c) => (c === POND ? 0 : 99));
    const queue = far.map((f, i) => i).filter((i) => !far[i]);
    for (const at of queue) for (let dir = 0; dir < 4; dir++) {
      const to = beside(size, at, dir);
      if (to < 0 || far[to] < 99 || cells[to] === HEDGE || cells[to] === DRAIN) continue;
      far[to] = far[at] + 1 + (cells[to] === MUD ? 0.5 : 0);
      queue.push(to);
    }
    return far;
  }
  /** A good way for a crowd, not always the shortest: keeps the most promising positions of every step. */
  function solveCrowd(garden, ducks, wide = 70, most = 70) {
    if (isWon(garden, ducks)) return [];
    if (isOver(garden, ducks)) return null;
    const far = distances(garden);
    const n = far.length;
    const spare = ducks.length - garden.need;
    const rate = (list) => {
      const rest = [];
      let lost = 0;
      for (const d of list) if (d === LOST) lost++; else if (d >= 0) rest.push(far[d % n] + (d >= n ? 0.5 : 0));
      rest.sort((a, b) => a - b);
      let sum = lost * 4;
      for (let i = 0; i < rest.length - (spare - lost); i++) sum += 2 + rest[i];
      return sum;
    };
    const seen = new Set();
    let layer = [{ ducks, way: null }];
    for (let steps = 0; steps < most && layer.length; steps++) {
      const next = [];
      for (const node of layer) for (let dir = 0; dir < 4; dir++) {
        const to = step(garden, node.ducks, dir);
        if (!to || isOver(garden, to)) continue;
        const key = to.slice().sort((a, b) => a - b).join();
        if (seen.has(key)) continue;
        seen.add(key);
        const way = { dir, before: node.way };
        if (isWon(garden, to)) {
          const list = [];
          for (let w = way; w; w = w.before) list.push(w.dir);
          return list.reverse();
        }
        next.push({ ducks: to, way, value: rate(to) });
      }
      layer = next.sort((a, b) => a.value - b.value).slice(0, wide);
    }
    return null;
  }

  /* ---------- Levels ---------- */

  /** Every fifth level has a crowd, and only most of them have to get home. */
  const isCrowd = (level) => level >= 10 && level % 5 === 0;
  function makeCrowd(level, attempt) {
    const size = level < 30 ? 7 : level < 80 ? 8 : 9;
    const many = Math.min(24, 10 + Math.floor(level / 10));
    const random = rng(level * 7307 + attempt * 104729);
    const n = size * size;
    const cells = new Array(n).fill(GRASS);
    const x = 1 + Math.floor(random() * (size - 3));
    const y = 1 + Math.floor(random() * (size - 3));
    for (const c of [0, 1, size, size + 1]) cells[y * size + x + c] = POND;
    const free = cells.map((c, i) => i).filter((i) => !cells[i]);
    const take = () => free.splice(Math.floor(random() * free.length), 1)[0];
    for (let i = 0; i < Math.round(n * 0.12); i++) cells[take()] = HEDGE;
    for (let i = 0; i < 2 + Math.floor(level / 40); i++) cells[take()] = DRAIN;
    for (let i = 0; i < (level < 25 ? 0 : 1 + (level % 3)); i++) cells[take()] = MUD;
    const ducks = Array.from({ length: many }, take);
    const garden = { size, cells, grumpy: false, need: Math.ceil(many * 0.8) };
    const way = solveCrowd(garden, ducks);
    return way && { ...garden, ducks, way };
  }
  const CROWDS = [12, 8, 2, 0, 37, 20, 18, 7, 8, 7, 4, 40, 36, 10, 10, 21, 7, 2, 8, 6, 4, 9, 3, 7, 5, 20, 2, 7, 14, 7, 36, 4, 19, 25, 1, 5, 8, 24, 7]; // the attempts that gave good gardens

  /** What level k is made of. */
  function shapeOf(level) {
    const grumpy = level >= 16 && level % 3 === 1;
    return {
      size: level < 4 ? 5 : level < 12 ? 6 : level < 60 ? 7 : 8,
      ducks: level < 3 ? 2 : grumpy ? 2 + (level > 45 ? 1 : 0) : level < 20 ? 2 + (level % 2) : 3 + (level > 70 && level % 4 === 0 ? 1 : 0),
      grumpy,
      drains: level < 4 ? 0 : level < 12 ? 2 : 3 + (level % 3),
      mud: level < 8 ? 0 : (level % 4) + (level > 40 ? 1 : 0),
      goal: Math.round(Math.min(4 + level * 0.3, 26)), // wanted number of steps
    };
  }

  /** One random garden for this level, with its shortest way, or null when it does not work. */
  function makeGarden(level, attempt) {
    const { size, ducks: count, grumpy, drains, mud } = shapeOf(level);
    const random = rng(level * 9973 + attempt * 131071);
    const n = size * size;
    const cells = new Array(n).fill(GRASS);
    const free = Array.from({ length: n }, (_, i) => i);
    const take = () => free.splice(Math.floor(random() * free.length), 1)[0];
    cells[take()] = POND;
    for (let i = 0, hedges = Math.round(n * (0.14 + random() * 0.14)); i < hedges; i++) cells[take()] = HEDGE;
    for (let i = 0; i < drains; i++) cells[take()] = DRAIN;
    for (let i = 0; i < mud; i++) cells[take()] = MUD;
    const ducks = Array.from({ length: count }, take);
    const garden = { size, cells, grumpy };
    const way = solve(garden, ducks);
    return way && { ...garden, ducks, way };
  }

  // The attempt that gave the best garden, for levels 1 to 200.
  const PICKS = ('dg 78 ev r 17o 8z2 16a 7pb 1h0 ct8 w1 ce5 50 6u9 e7 cgk v3 7la 3t5 9s 33 39y eb tn 3hd 9a ax 4hf 89 '
    + 'v0 2gu 19m 7o 6s3 li na 502 j8 bw 12x jz 8b oj 4x bj 6h kx xp 2f jd d5 26 nn ay 5w y4 6k 4v bn 29 1j '
    + 'h 2z 3i u 3c 4 a9 c 46 5p 18 3 9q f 5p 1 48 u 14 57 4q 3o 1i b 4j 2j 3r 6g 49 m p 23 v 1 r d 7b 5j '
    + '42 8o bb 1q 1b 20 40 3s f 1h 83 60 1a 80 ap 1q 12 6p 3c 84 1d s 3j v 3m 2p 8z 14 11 11 33 3v 1b 1i '
    + '3a 5 3q 64 81 x 1i i 1f 39 0 z 14 y 4e 7d 5v 1e 2j 6c 1d 5w a 1q av 3j 3u 28 91 y q 65 1z 4x 1e 1e e '
    + '2l 34 f 6b m 1c 5 4o 5w 9 3 ef 58 3g 6g 1h l 22 23 z 6x i 2d u 4f 4x 5c 7t 2h b').split(' ').map((s) => parseInt(s, 36));

  /** Same level number, same garden, on every device. After level 200 come 101 to 200, turned over. */
  function createLevel(level) {
    if (isCrowd(level) && level <= PICKS.length) return makeCrowd(level, CROWDS[level / 5 - 2]);
    if (level <= PICKS.length) return makeGarden(level, PICKS[level - 1]);
    const { size, cells, grumpy, ducks, way, need } = createLevel(101 + ((level - PICKS.length - 1) % 100));
    const turned = (c) => (c % size) * size + Math.floor(c / size); // rows become columns
    return { size, grumpy, ...(need && { need }), cells: cells.map((_, c) => cells[turned(c)]), ducks: ducks.map(turned), way: way.map((d) => [3, 2, 1, 0][d]) };
  }

  return { GRASS, HEDGE, DRAIN, MUD, POND, HOME, LOST, DIRS, beside, step, isHome, isLost, isWon, isOver, count, solveCrowd, isCrowd, makeCrowd, solve, shapeOf, makeGarden, createLevel };
});
