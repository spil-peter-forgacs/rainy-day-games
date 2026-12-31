/*
 * A caterpillar on tiles all over a box. Belts of tiles slide round the box, tile by tile. No drawing in here.
 * A box has `dims` [a, b, c] tiles along x, y and z. Its middle is 0, and a tile is 2 wide, so the middle of a cell lies at
 * whole numbers. Directions are 0 to 5: +x, -x, +y, -y, +z, -z. A cell has a place and the side it is on (`out`).
 * A tile has a kind, `up`, the direction its first opening points to, and `home`, the cell where it belongs. That one
 * only gives the colour of its floor and the size of its ring, both as a help: the caterpillar is whole when it hangs together. A move is [axis, layer, by]: the belt round this
 * axis goes `by` tiles on, with the right hand rule.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [PLAIN, HEAD, TAIL, LINE, BEND] = [0, 1, 2, 3, 4];
  // Openings of every kind, as quarters against the clock from `up`, seen from outside.
  const OPEN = [[], [0], [0], [0, 2], [0, 1]];
  const back = (d) => d ^ 1;
  const vector = (d) => { const v = [0, 0, 0]; v[d >> 1] = d & 1 ? -1 : 1; return v; };
  const direction = (v) => { const a = v.findIndex((x) => Math.abs(x) > 0.5); return a * 2 + (v[a] > 0 ? 0 : 1); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /** A quarter against the clock on the side `out`. */
  const quarter = Array.from({ length: 6 }, (_, out) => Array.from({ length: 6 }, (__, d) => (d >> 1 === out >> 1 ? d : direction(cross(vector(out), vector(d))))));
  const rotate = (out, d, k) => { let e = d; for (let i = 0; i < k; i++) e = quarter[out][e]; return e; };

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const boxes = new Map();
  /** All cells of a box, which one comes next in each direction, and all belts. */
  function boxOf(dims) {
    const name = dims.join('x');
    if (boxes.has(name)) return boxes.get(name);
    const cells = [];
    const index = new Map();
    for (let out = 0; out < 6; out++) {
      const axis = out >> 1;
      const [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
      for (let i = 0; i < dims[p]; i++) for (let j = 0; j < dims[q]; j++) { const at = [0, 0, 0]; at[axis] = (out & 1 ? -1 : 1) * dims[axis]; at[p] = 2 * i - dims[p] + 1; at[q] = 2 * j - dims[q] + 1; index.set(`${at}|${out}`, cells.length); cells.push({ at, out }); }
    }
    /** One step on, over the edge if there is one: [cell, direction after it]. */
    const next = cells.map(({ at, out }) => Array.from({ length: 6 }, (_, d) => {
      if (d >> 1 === out >> 1) return null;
      const v = vector(d);
      const to = at.map((x, i) => x + 2 * v[i]);
      if (Math.abs(to[d >> 1]) < dims[d >> 1]) return [index.get(`${to}|${out}`), d];
      const over = at.slice();
      over[d >> 1] = v[d >> 1] * dims[d >> 1];
      over[out >> 1] = (out & 1 ? -1 : 1) * (dims[out >> 1] - 1);
      return [index.get(`${over}|${d}`), back(out)];
    }));
    const belts = [0, 1, 2].map((axis) => Array.from({ length: dims[axis] }, (_, layer) => {
      const list = [];
      // Begins on the side after the axis and goes round by the right hand rule.
      const out = ((axis + 1) % 3) * 2;
      let cell = cells.findIndex((c) => c.out === out && c.at[axis] === 2 * layer - dims[axis] + 1);
      let d = ((axis + 2) % 3) * 2;
      const first = cell;
      do { list.push([cell, d]); [cell, d] = next[cell][d]; } while (cell !== first);
      return list;
    }));
    const box = { dims, cells, next, belts };
    boxes.set(name, box);
    return box;
  }

  /** How a direction on a tile turns when the tile goes one step in direction d, from one cell to the next. */
  const carry = (v, d, after) => (v === d ? after : v === back(d) ? back(after) : v);

  function slide(dims, state, [axis, layer, by]) {
    const { belts } = boxOf(dims);
    const belt = belts[axis][layer];
    const n = belt.length;
    const k = ((by % n) + n) % n;
    if (!k) return state;
    const kind = state.kind.slice();
    const up = state.up.slice();
    const home = state.home.slice();
    belt.forEach(([cell], i) => {
      let v = state.up[cell];
      for (let j = 0; j < k; j++) v = carry(v, belt[(i + j) % n][1], belt[(i + j + 1) % n][1]);
      const [to] = belt[(i + k) % n];
      kind[to] = state.kind[cell];
      up[to] = v;
      home[to] = state.home[cell];
    });
    return { kind, up, home };
  }

  /** The openings of a cell as directions. */
  const doors = (dims, state, cell) => { const { out } = boxOf(dims).cells[cell]; return OPEN[state.kind[cell]].map((k) => rotate(out, state.up[cell], k)); };
  /** From the head to the tail through all pieces: gives the cells in order as far as they hang together. */
  function trace(dims, state) {
    const { next } = boxOf(dims);
    let cell = state.kind.indexOf(HEAD);
    let [d] = doors(dims, state, cell);
    const list = [cell];
    for (;;) {
      const [to, after] = next[cell][d];
      const open = doors(dims, state, to);
      if (!open.includes(back(after)) || list.includes(to)) return list;
      list.push(to);
      if (state.kind[to] === TAIL) return list;
      cell = to;
      d = open.find((o) => o !== back(after));
    }
  }
  const lengthOf = (state) => state.kind.filter(Boolean).length;
  const solved = (dims, state) => trace(dims, state).length === lengthOf(state);

  /** Which box, how long the caterpillar, how many slides. */
  function shapeOf(number) {
    const boxesNow = [[2, 2, 2], [3, 2, 2], [2, 2, 2], [3, 3, 2], [3, 2, 2], [3, 3, 3], [3, 3, 2], [4, 3, 2], [3, 3, 3], [4, 3, 3]];
    const at = number <= 12 ? Math.min(3, Math.floor((number - 1) / 3)) : Math.min(9, 1 + ((number * 7) % (4 + Math.min(5, Math.floor(number / 12)))));
    const dims = boxesNow[at];
    const cells = 2 * (dims[0] * dims[1] + dims[1] * dims[2] + dims[0] * dims[2]);
    const many = number <= 2 ? 1 : number <= 7 ? 2 : Math.min(9, dims[0] + dims[1] + dims[2] - 1, 3 + Math.floor((number - 8) / 9));
    if (number <= 8) return { dims: number <= 2 ? [2, 2, 2] : [3, 3, 2], long: [4, 4, 5, 6, 6, 7, 7, 8][number - 1], many: number <= 4 ? 1 : 2, sides: 1 };
    const small = dims.slice().sort((a, b) => a - b); // two sides may be the two smallest ones
    return { dims, long: Math.min(Math.round(cells * 0.42), number <= 16 ? Math.floor(small[0] * small[1] * 1.75) : 99, 5 + Math.floor(number / 3) + (at > 2 ? 2 : 0)), many, sides: number <= 16 ? 2 : 6 };
  }
  function winding(dims, long, random, sides) {
    const { cells, next } = boxOf(dims);
    let allowed = null;
    for (;;) {
      // At first it lies on one side only, then on two that touch.
      const outs = sides === 1 ? [2 * Math.floor(random() * 3) + Math.floor(random() * 2)] : null;
      if (outs) while (cells.filter((c) => c.out === outs[0]).length < long) outs[0] = (outs[0] + 1) % 6;
      if (sides === 2) { const a = Math.floor(random() * 6); const b = (a + 2 + Math.floor(random() * 4)) % 6; if (a >> 1 === b >> 1) continue; allowed = [a, b]; } else allowed = outs;
      const may = (c) => !allowed || allowed.includes(cells[c].out);
      let cell = Math.floor(random() * cells.length);
      if (!may(cell)) continue;
      const path = [[cell, -1, -1]]; // cell, way in, way out
      const used = new Set([cell]);
      while (path.length < long) {
        const ways = [0, 1, 2, 3, 4, 5].filter((d) => next[cell][d] && !used.has(next[cell][d][0]) && may(next[cell][d][0]));
        if (!ways.length) break;
        const d = ways[Math.floor(random() * ways.length)];
        path[path.length - 1][2] = d;
        const [to, after] = next[cell][d];
        path.push([to, back(after), -1]);
        used.add(to);
        cell = to;
      }
      if (path.length < long) continue;
      const kind = new Array(cells.length).fill(PLAIN);
      const up = cells.map(({ out }) => (out >> 1 === 1 ? 0 : 2));
      path.forEach(([c, inn, outw], i) => {
        const { out } = cells[c];
        if (i === 0) { kind[c] = HEAD; up[c] = outw; } else if (i === long - 1) { kind[c] = TAIL; up[c] = inn; } else if (inn === back(outw)) { kind[c] = LINE; up[c] = inn; } else { kind[c] = BEND; up[c] = quarter[out][inn] === outw ? inn : outw; }
      });
      const order = cells.map(() => -1);
      path.forEach(([c], i) => { order[c] = i; });
      return { kind, up, home: cells.map((_, c) => c), order };
    }
  }
  const movesOf = (dims) => boxOf(dims).belts.flatMap((list, axis) => list.flatMap((belt, layer) => Array.from({ length: belt.length - 1 }, (_, i) => [axis, layer, i + 1 > belt.length / 2 ? i + 1 - belt.length : i + 1])));
  /** The shortest way of at most `most` slides (1 or 2), or null. */
  function search(dims, state, most) {
    if (solved(dims, state)) return [];
    const moves = movesOf(dims);
    const after = moves.map((m) => slide(dims, state, m));
    const one = after.findIndex((s) => solved(dims, s));
    if (one >= 0) return [moves[one]];
    if (most < 2) return null;
    for (let i = 0; i < moves.length; i++) for (const m of moves) if ((m[0] !== moves[i][0] || m[1] > moves[i][1]) && solved(dims, slide(dims, after[i], m))) return [moves[i], m];
    return null;
  }
  /** Slides of the same belt after each other count as one. Belts round one axis do not disturb each other. */
  function shorten(dims, moves) {
    const out = [];
    for (const [axis, layer, by] of moves) {
      let i = out.length - 1;
      while (i >= 0 && out[i][0] === axis && out[i][1] !== layer) i--;
      if (i >= 0 && out[i][0] === axis) {
        const n = boxOf(dims).belts[axis][layer].length;
        let sum = (((out[i][2] + by) % n) + n) % n;
        if (sum > n / 2) sum -= n;
        if (sum) out[i] = [axis, layer, sum]; else out.splice(i, 1);
      } else out.push([axis, layer, by]);
    }
    return out;
  }

  /** { dims, state, mix: the slides that mixed it, target }. */
  function createLevel(number) {
    const { dims, long, many, sides } = shapeOf(number);
    const random = rng(number * 61 + 3);
    const { belts } = boxOf(dims);
    for (;;) {
      const whole = winding(dims, long, random, sides);
      let state = { kind: whole.kind, up: whole.up, home: whole.home };
      let mix = [];
      for (let i = 0; i < 60 && mix.length < many; i++) {
        const axis = Math.floor(random() * 3);
        const layer = Math.floor(random() * dims[axis]);
        const by = (1 + Math.floor(random() * Math.min(4, belts[axis][layer].length / 2 - 0.5))) * (random() < 0.5 ? -1 : 1);
        if (belts[axis][layer].filter(([c]) => state.kind[c]).length < 2) continue; // an empty belt changes nothing
        const longer = shorten(dims, mix.concat([[axis, layer, by]]));
        if (longer.length <= mix.length) continue;
        mix = longer;
        state = slide(dims, state, [axis, layer, by]);
      }
      if (mix.length < many || solved(dims, state)) continue;
      const near = search(dims, state, Math.min(2, many - 1) || 1);
      if (near && near.length < many) continue;
      return { number, dims, state, mix, target: many, long, order: whole.order, goal: whole };
    }
  }
  function advise(dims, state, path) {
    return search(dims, state, 2) || shorten(dims, path).reverse().map(([a, l, by]) => [a, l, -by]);
  }

  return { PLAIN, HEAD, TAIL, LINE, BEND, OPEN, vector, back, rotate, carry, boxOf, slide, doors, trace, lengthOf, solved, shapeOf, search, shorten, createLevel, advise };
});
