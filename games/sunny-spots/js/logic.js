/*
 * Rules and solver of Sunny Spots, without any drawing.
 *
 * The mole walks over grass and pushes flower pots, one at a time, never pulls. All pots have to
 * end up on sunny spots. Cells that are not hedges have numbers; a state is where the mole stands
 * and where the pots are: { mole, pots }.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./levels.js'));
  else root.Logic = factory(root.LEVELS);
})(typeof self !== 'undefined' ? self : this, function (LEVELS) {
  'use strict';

  const LAST = LEVELS.length;
  const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // right, left, down, up
  const back = (way) => way ^ 1;

  /** Level 1 to LAST; later ones are the second half again, turned over. */
  function createLevel(number) {
    const again = number > LAST;
    const half = LAST / 2;
    const text = LEVELS[again ? half + ((number - LAST - 1) % half) : number - 1];
    const [target, map] = text.split(' ');
    let rows = map.split('/').map((row) => row.split(''));
    if (again) {
      const round = Math.floor((number - LAST - 1) / half) % 3;
      if (round !== 1) rows = rows.map((row) => row.slice().reverse());
      if (round !== 0) rows = rows.slice().reverse();
    }
    const [w, h] = [rows[0].length, rows.length];
    const spots = [];
    const sunny = [];
    const pots = [];
    const at = new Map();
    let mole = 0;
    rows.forEach((row, y) => row.forEach((sign, x) => {
      if (sign === '#') return;
      const cell = spots.length;
      at.set(y * w + x, cell);
      spots.push([x, y]);
      sunny.push('.*+'.includes(sign));
      if ('$*'.includes(sign)) pots.push(cell);
      if ('@+'.includes(sign)) mole = cell;
    }));
    // near[cell][way]: the next cell in that direction, or -1
    const near = spots.map(([x, y]) => WAYS.map(([u, v]) => {
      const [a, b] = [x + u, y + v];
      return a < 0 || b < 0 || a >= w || b >= h || !at.has(b * w + a) ? -1 : at.get(b * w + a);
    }));
    return { number, w, h, spots, sunny, near, target: Number(target), start: { mole, pots } };
  }

  const isDone = (level, { pots }) => pots.every((p) => level.sunny[p]);

  /** One step. Returns the new state with `pushed` (number of the pot, or -1), or null when blocked. */
  function step(level, { mole, pots }, way) {
    const to = level.near[mole][way];
    if (to < 0) return null;
    const pushed = pots.indexOf(to);
    if (pushed < 0) return { mole: to, pots, pushed };
    const next = level.near[to][way];
    if (next < 0 || pots.includes(next)) return null;
    return { mole: to, pots: pots.map((p, i) => (i === pushed ? next : p)), pushed };
  }

  /** Ways to walk from `from` to `to` around the pots, or null. */
  function walk(level, pots, from, to) {
    const came = new Map([[from, null]]);
    for (const cell of came.keys()) { // a Map also visits what is added on the way
      if (cell === to) break;
      level.near[cell].forEach((e, way) => { if (e >= 0 && !came.has(e) && !pots.includes(e)) came.set(e, [cell, way]); });
    }
    if (!came.has(to)) return null;
    const ways = [];
    for (let c = to; came.get(c); [c] = came.get(c)) ways.unshift(came.get(c)[1]);
    return ways;
  }

  /** Everywhere one pot can be brought while the others stay: a Map from cell to the ways to go. */
  function reach(level, state, i) {
    const others = state.pots.filter((_, k) => k !== i);
    const first = { pot: state.pots[i], mole: state.mole, ways: [] };
    const found = new Map();
    const seen = new Set();
    const queue = [first];
    for (const now of queue) {
      const pots = others.concat(now.pot);
      WAYS.forEach((_, way) => {
        const stand = level.near[now.pot][back(way)];
        const next = level.near[now.pot][way];
        if (stand < 0 || next < 0 || others.includes(next) || others.includes(stand) || seen.has(now.pot * 4 + way + stand * 400)) return;
        const steps = walk(level, pots, now.mole, stand);
        if (!steps) return;
        seen.add(now.pot * 4 + way + stand * 400);
        const after = { pot: next, mole: now.pot, ways: now.ways.concat(steps, way) };
        if (!found.has(next) && next !== state.pots[i]) found.set(next, after.ways);
        queue.push(after);
      });
    }
    return found;
  }

  /**
   * Knows for every state from which the garden can still be finished how many pushes it takes. It
   * starts from the finished gardens and pulls the pots back until nothing new turns up.
   */
  function createSolver(level) {
    const n = level.near.length;
    const { near } = level;
    const half = Math.ceil(n / 2);
    const mark = new Int32Array(n);
    const area = new Int32Array(n);
    let stamp = 0;
    /** Marks where the mole can walk and returns the lowest cell of it. */
    function flood(mole, full) {
      stamp++;
      area[0] = mole;
      mark[mole] = stamp;
      let low = mole;
      for (let i = 0, end = 1; i < end; i++) {
        for (let way = 0; way < 4; way++) {
          const e = near[area[i]][way];
          if (e < 0 || mark[e] === stamp || full[e]) continue;
          mark[e] = stamp;
          area[end++] = e;
          if (e < low) low = e;
        }
      }
      return low;
    }
    const full = new Uint8Array(n);
    const fill = (pots, value) => { for (const p of pots) full[p] = value; };
    function keyOf(pots, low) { // two halves of a row of bits, then the mole
      let a = 0;
      let b = 0;
      for (const p of pots) if (p < half) a += 2 ** p; else b += 2 ** (p - half);
      return (low * 2 ** half + b) * 2 ** half + a;
    }

    const known = new Map();
    const queue = [];
    const add = (pots, mole, far) => {
      fill(pots, 1);
      const key = keyOf(pots, flood(mole, full));
      fill(pots, 0);
      if (known.has(key)) return;
      known.set(key, far);
      queue.push([pots, mole, far]);
    };
    const goal = level.sunny.map((s, c) => (s ? c : -1)).filter((c) => c >= 0);
    for (let c = 0; c < n; c++) if (!level.sunny[c]) add(goal, c, 0);
    for (const [pots, mole, far] of queue) {
      fill(pots, 1);
      flood(mole, full);
      const walks = mark.slice();
      const now = stamp;
      fill(pots, 0);
      pots.forEach((p, i) => {
        for (let way = 0; way < 4; way++) {
          const stand = near[p][way];
          if (stand < 0 || walks[stand] !== now) continue;
          const behind = near[stand][way];
          if (behind < 0 || pots.includes(behind)) continue;
          add(pots.map((q, k) => (k === i ? stand : q)), behind, far + 1);
        }
      });
    }

    /** Pushes still needed, or -1 when it can't be done any more. */
    function left(state) {
      fill(state.pots, 1);
      const key = keyOf(state.pots, flood(state.mole, full));
      fill(state.pots, 0);
      return known.has(key) ? known.get(key) : -1;
    }

    /** The best next push: { pot, way, to } or null. */
    function best(state) {
      const far = left(state);
      if (far < 1) return null;
      const options = [];
      state.pots.forEach((p, pot) => {
        for (let way = 0; way < 4; way++) {
          const stand = near[p][back(way)];
          const to = near[p][way];
          if (stand < 0 || to < 0 || state.pots.includes(to)) continue;
          const steps = walk(level, state.pots, state.mole, stand);
          if (!steps) continue;
          const after = { mole: p, pots: state.pots.map((q, k) => (k === pot ? to : q)) };
          if (left(after) === far - 1) options.push({ pot, way, to, steps });
        }
      });
      options.sort((a, b) => a.steps.length - b.steps.length); // the one closest by
      return options[0] || null;
    }
    return { left, best, size: known.size };
  }

  return { LAST, WAYS, createLevel, isDone, step, walk, reach, createSolver };
});
