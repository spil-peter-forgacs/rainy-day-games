/*
 * Rules and computer player of Rain Chain, without any drawing.
 *
 * Drops fill COLS x ROWS cells, row by row from the top. A chain runs through three or more
 * touching drops of one colour, also diagonally. They go to the jars, the rest falls down and
 * new drops rain in. What rains in depends only on the level, the column and how much has
 * fallen there, so the same chains always give the same result.
 *
 * A cell is a colour 0 to 4, plus CLOUD for a little cloud that takes its neighbours along,
 * or STONE, which can't be chained but breaks when something next to it goes.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 7;
  const ROWS = 8;
  const N = COLS * ROWS;
  const CLOUD = 8;
  const STONE = 7;
  const SHORTEST = 3;
  const LONG = 6; // a chain this long leaves a cloud behind
  const NAMES = ['red', 'yellow', 'blue', 'aqua', 'purple'];

  /** One random number from 0 to 1 for these three whole numbers. */
  function noise(a, b, c) {
    let t = (Math.imul(a, 0x9E3779B1) ^ Math.imul(b + 1, 0x85EBCA6B) ^ Math.imul(c + 1, 0xC2B2AE35)) | 0;
    t = Math.imul(t ^ (t >>> 15), 0x2C1B3C6D);
    t = Math.imul(t ^ (t >>> 12), 0x297A2D39);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  }

  const NEAR = Array.from({ length: N }, (_, c) => {
    const list = [];
    const [x, y] = [c % COLS, Math.floor(c / COLS)];
    for (let v = y - 1; v <= y + 1; v++) for (let u = x - 1; u <= x + 1; u++) if ((u !== x || v !== y) && u >= 0 && v >= 0 && u < COLS && v < ROWS) list.push(v * COLS + u);
    return list;
  });

  const isStone = (d) => d === STONE;
  const colorOf = (d) => (d === STONE ? -1 : d % CLOUD);
  const isCloud = (d) => d >= CLOUD;

  /* ---------- Levels ---------- */

  function shapeOf(level) {
    const jars = level < 3 ? 1 : level < 8 ? 2 : 2 + (level % 3 ? 1 : 0) + (level > 45 && level % 4 === 0 ? 1 : 0);
    return {
      colors: level < 7 ? 4 : 5,
      jars,
      size: Math.round(Math.min(9 + level * 0.32, 30) + (jars === 1 ? 5 : 0) - (jars > 2 ? 3 : 0)),
      stones: level < 6 ? 0 : level % 2 ? 0.05 : 0.09,
    };
  }

  /** What rains into column x as number n; the first ROWS of them are the start. */
  function rain(level, x, n) {
    const { colors, stones } = shapeOf(level);
    const value = noise(level * 31 + 7, x, n);
    if (value < (n < ROWS ? stones : stones * 0.5)) return STONE;
    const first = Math.floor(noise(level, 91, 0) * 5); // which colours take part
    return (first + Math.floor(noise(level * 17 + 3, n, x) * colors)) % 5;
  }

  function createLevel(level) {
    const { jars, size } = shapeOf(level);
    const cells = Array.from({ length: N }, (_, c) => rain(level, c % COLS, ROWS - 1 - Math.floor(c / COLS)));
    const need = [0, 0, 0, 0, 0];
    const present = [0, 1, 2, 3, 4].filter((c) => cells.includes(c)).sort((a, b) => noise(level, 57, a) - noise(level, 57, b));
    present.slice(0, jars).forEach((c, i) => { need[c] = size + Math.floor(noise(level, 58, i) * 5) - 2; });
    const start = { level, cells, fed: new Array(COLS).fill(ROWS), need, winds: 0 };
    blow(start);
    return { number: level, start, need: need.slice() };
  }

  /* ---------- Playing ---------- */

  const isDone = (state) => state.need.every((n) => n <= 0);

  /** Whether these cells can be linked as they are. */
  function canChain(state, chain) {
    const color = colorOf(state.cells[chain[0]]);
    return chain.length >= SHORTEST && color >= 0 && new Set(chain).size === chain.length
      && chain.every((c, i) => colorOf(state.cells[c]) === color && (!i || NEAR[c].includes(chain[i - 1])));
  }

  /** Whether any chain is left. */
  function hasChain({ cells }) {
    return cells.some((d, c) => colorOf(d) >= 0 && NEAR[c].filter((e) => colorOf(cells[e]) === colorOf(d)).length > 1);
  }

  /** Without a chain left, the wind mixes the drops until there is one. */
  function blow(state) {
    let blown = false;
    while (!hasChain(state) && state.winds < 500) {
      blown = true;
      state.winds++;
      for (let i = N - 1; i > 0; i--) {
        const j = Math.floor(noise(state.level + 5000, state.winds, i) * (i + 1));
        [state.cells[i], state.cells[j]] = [state.cells[j], state.cells[i]];
      }
    }
    return blown;
  }

  /**
   * Takes a chain away. Returns the new state, what went (`gone`, in order: { cell, drop }), and
   * for every cell the row its drop came from (`from`, above the field when negative).
   */
  function collect(state, chain) {
    const { cells } = state;
    const color = colorOf(cells[chain[0]]);
    const taken = new Set(chain);
    for (const c of taken) if (isCloud(cells[c])) for (const e of NEAR[c]) taken.add(e); // clouds can set off clouds
    for (const c of [...taken]) for (const e of NEAR[c]) if (isStone(cells[e]) && isBeside(c, e)) taken.add(e);
    const gone = [...taken].map((cell) => ({ cell, drop: cells[cell] }));
    const need = state.need.slice();
    for (const { drop } of gone) if (!isStone(drop)) need[colorOf(drop)] = Math.max(0, need[colorOf(drop)] - 1);
    const next = { ...state, cells: new Array(N), fed: state.fed.slice(), need };
    const from = new Array(N);
    const gift = chain.length >= LONG ? chain[chain.length - 1] : -1;
    for (let x = 0; x < COLS; x++) {
      let to = ROWS - 1;
      for (let y = ROWS - 1; y >= 0; y--) {
        const c = y * COLS + x;
        if (taken.has(c) && c !== gift) continue;
        next.cells[to * COLS + x] = c === gift ? color + CLOUD : cells[c];
        from[to * COLS + x] = y;
        to--;
      }
      for (let above = -1; to >= 0; to--, above--) {
        next.cells[to * COLS + x] = rain(state.level, x, next.fed[x]++);
        from[to * COLS + x] = above;
      }
    }
    const blown = !isDone(next) && blow(next);
    return { state: next, gone, from, gift, blown };
  }

  const isBeside = (a, b) => Math.abs(a - b) === COLS || (Math.abs(a - b) === 1 && Math.floor(a / COLS) === Math.floor(b / COLS));

  /* ---------- Computer player ---------- */

  /** Good chains: for every patch of one colour, the longest line found through it. */
  function chains(state) {
    const { cells } = state;
    const seen = new Uint8Array(N);
    const found = [];
    for (let s = 0; s < N; s++) {
      const color = colorOf(cells[s]);
      if (seen[s] || color < 0) continue;
      const patch = [s];
      seen[s] = 1;
      for (const c of patch) for (const e of NEAR[c]) if (!seen[e] && colorOf(cells[e]) === color) { seen[e] = 1; patch.push(e); }
      if (patch.length < SHORTEST) continue;
      const lines = [];
      for (const begin of patch) { // always go where the fewest ways out are left
        const used = new Set([begin]);
        const line = [begin];
        for (let at = begin; ;) {
          let next = -1;
          let fewest = 9;
          for (const e of NEAR[at]) {
            if (used.has(e) || colorOf(cells[e]) !== color) continue;
            const ways = NEAR[e].filter((f) => !used.has(f) && colorOf(cells[f]) === color).length;
            if (ways < fewest) { fewest = ways; next = e; }
          }
          if (next < 0) break;
          used.add(next);
          line.push(next);
          at = next;
        }
        if (line.length >= SHORTEST) lines.push(line);
      }
      lines.sort((a, b) => b.length - a.length);
      if (lines.length) found.push(lines[0]);
      const other = lines.find((l) => l.length >= LONG && l[l.length - 1] !== lines[0][lines[0].length - 1]);
      if (other) found.push(other);
    }
    return found;
  }

  /** How good a field looks: little left to collect, and big patches of what is needed. */
  function rate(state) {
    let value = 0;
    for (const n of state.need) value -= n * 10 + (n > 0 ? 12 : 0);
    for (let c = 0; c < N; c++) {
      const d = state.cells[c];
      const color = colorOf(d);
      if (color < 0) { value -= 1; continue; }
      if (isCloud(d)) value += 7;
      if (state.need[color] <= 0) continue;
      for (const e of NEAR[c]) if (colorOf(state.cells[e]) === color) value += 0.7;
    }
    return value;
  }

  /** Looks for few chains that fill all jars, following the `width` best fields at a time. */
  function findRoute(start, width = 30) {
    let beam = [{ state: start, route: [], value: 0 }];
    for (let depth = 0; depth < 60; depth++) {
      const next = [];
      const known = new Set();
      for (const { state, route } of beam) {
        for (const chain of chains(state)) {
          const after = collect(state, chain).state;
          const way = route.concat([chain]);
          if (isDone(after)) return way;
          const key = after.cells.join();
          if (known.has(key)) continue;
          known.add(key);
          next.push({ state: after, route: way, value: rate(after) });
        }
      }
      next.sort((a, b) => b.value - a.value);
      beam = next.slice(0, width);
    }
    return null;
  }

  return { COLS, ROWS, N, CLOUD, STONE, SHORTEST, LONG, NAMES, NEAR, isStone, isCloud, colorOf, shapeOf, createLevel, isDone, canChain, hasChain, collect, chains, findRoute };
});
