/*
 * A cube whose layers turn, without any drawing. It has n by n by n blocks. A block knows where it belongs (`home`),
 * where it is (`at`) and how it is turned (`m`, three rows of a matrix). Places run from -(n-1) to n-1 in steps of 2.
 * A move is [axis 0 to 2, layer 0 to n-1, turn 1 or -1]; 1 turns against the clock, seen from the end of the axis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Small cubes and big ones take turns; the number of twists grows slowly. */
  function sizeOf(number) {
    if (number <= 6) return [2, [1, 2, 2, 3, 3, 4][number - 1]];
    const small = number % 3 === 0;
    const far = number - 7;
    return small ? [2, Math.min(11, 4 + Math.floor(far / 6))] : [3, Math.min(20, 2 + Math.floor(far / 4))];
  }
  function newCube(n) {
    const list = [];
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) if ([x, y, z].some((v) => v === 0 || v === n - 1)) { const p = [x, y, z].map((v) => 2 * v - n + 1); list.push({ home: p, at: p, m: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }); }
    return { n, list };
  }
  /** Turns a vector a quarter round an axis. */
  function quarter(v, axis, turn) {
    const [a, b] = [(axis + 1) % 3, (axis + 2) % 3];
    const out = v.slice();
    out[a] = -turn * v[b];
    out[b] = turn * v[a];
    return out.map((x) => x + 0); // no -0
  }
  const layerOf = (cube, at, axis) => (at[axis] + cube.n - 1) / 2;
  function turn(cube, [axis, layer, way]) {
    return { n: cube.n, list: cube.list.map((b) => {
      if (layerOf(cube, b.at, axis) !== layer) return b;
      const columns = [0, 1, 2].map((c) => quarter([b.m[0][c], b.m[1][c], b.m[2][c]], axis, way));
      return { home: b.home, at: quarter(b.at, axis, way), m: [0, 1, 2].map((r) => columns.map((c) => c[r])) };
    }) };
  }
  const apply = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  /** The sides of a block that can be seen: [axis, -1 or 1]. */
  const sides = (n, home) => home.flatMap((v, axis) => (Math.abs(v) === n - 1 ? [[axis, Math.sign(v)]] : []));
  /** Whole, however the cube as such is turned: all blocks fit to the first one. Middles may be turned in place. */
  function solved({ n, list }) {
    const { m } = list[0]; // a corner
    return list.every((b) => apply(m, b.home).every((v, i) => v === b.at[i]) && sides(n, b.home).every(([axis, way]) => { const v = [0, 0, 0]; v[axis] = way; const [p, q] = [apply(m, v), apply(b.m, v)]; return p.every((x, i) => x === q[i]); }));
  }
  const back = ([axis, layer, way]) => [axis, layer, -way];

  /** Leaves out what cancels itself: a turn and its opposite, and four equal turns; turns round one axis may swap. */
  function shorten(moves) {
    const out = [];
    for (const move of moves) {
      out.push(move);
      for (;;) {
        let from = out.length - 1;
        while (from > 0 && out[from - 1][0] === move[0]) from--;
        const group = out.splice(from);
        const sum = new Map();
        for (const [, layer, way] of group) sum.set(layer, (sum.get(layer) || 0) + way);
        for (const [layer, total] of sum) { const k = ((total % 4) + 4) % 4; for (let i = 0; i < (k === 3 ? 1 : k); i++) out.push([move[0], layer, k === 3 ? -1 : 1]); }
        break;
      }
    }
    return out;
  }

  const waysOf = (n) => { const list = []; for (let axis = 0; axis < 3; axis++) for (let layer = 0; layer < n; layer++) for (const way of [1, -1]) list.push([axis, layer, way]); return list; };
  /** The shortest way within so many moves, or null. */
  function search(cube, most) {
    if (solved(cube)) return [];
    const ways = waysOf(cube.n).filter(([, layer]) => cube.n > 2 || layer > 0); // on the small one both halves do the same
    const go = (c, left, last) => {
      for (const w of ways) {
        if (last && w[0] === last[0] && (w[1] < last[1] || (w[1] === last[1] && w[2] !== last[2]))) continue;
        const next = turn(c, w);
        if (left === 1) { if (solved(next)) return [w]; continue; }
        const rest = go(next, left - 1, w);
        if (rest) return [w, ...rest];
      }
      return null;
    };
    for (let k = 1; k <= most; k++) { const found = go(cube, k, null); if (found) return found; }
    return null;
  }

  /** { n, twists: the moves that mixed it, cube, target }. */
  function createLevel(number) {
    const [n, many] = sizeOf(number);
    const random = rng(number * 71 + 9);
    const ways = waysOf(n);
    for (;;) {
      let twists = [];
      while (twists.length < many) twists = shorten(twists.concat([ways[Math.floor(random() * ways.length)]]));
      const cube = twists.reduce(turn, newCube(n));
      if (solved(cube)) continue;
      const near = search(cube, Math.min(many - 1, n === 2 ? 4 : 3));
      if (near) continue; // it would be easier than it should be
      return { number, n, twists, cube, target: many };
    }
  }
  /** What to do next: a short way when there is one, else back along the way it came. */
  function advise(cube, path) {
    const short = search(cube, cube.n === 2 ? 4 : 3);
    if (short) return short;
    return shorten(path).reverse().map(back);
  }

  return { createLevel, sizeOf, newCube, quarter, layerOf, turn, apply, sides, solved, back, shorten, search, advise };
});
