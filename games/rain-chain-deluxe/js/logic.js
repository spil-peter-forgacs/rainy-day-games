/*
 * Rules and computer player of Rain Chain Deluxe, without any drawing.
 *
 * Drops fill COLS x ROWS cells, row by row from the top; some levels leave out cells at the top or
 * the bottom of a column. A chain runs through three or more touching drops of one colour, also
 * diagonally. The drops go away, the rest falls and new drops rain in. What rains in depends only
 * on the level, the column and how much has fallen there, so the same moves always give the same
 * result.
 *
 * A cell is one number:
 *   -1                                nothing, outside the field
 *   colour + 5 * power + 25 * ice     a drop; power 0 to 4, ice 0 to 2 layers
 *   BOX + 1 to 3                      a box that needs so many hits
 *   NUT                               falls down and is collected at the bottom
 *   MOSS                              grows after every chain that leaves all moss alone
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 7;
  const ROWS = 8;
  const N = COLS * ROWS;
  const NONE = -1;
  const [ROW, COLUMN, BOMB, SUN] = [1, 2, 3, 4]; // powers
  const [BOX, NUT, MOSS] = [100, 110, 120];
  const SHORTEST = 3;
  const GIFTS = [[10, SUN], [8, BOMB], [6, ROW]]; // what a chain this long leaves behind
  const FULL = 12; // drops that wake up a helper
  const NAMES = ['red', 'yellow', 'blue', 'aqua', 'purple'];
  // One helper per colour, in the order of the colours.
  const [HEDGEHOG, BUTTERFLY, DUCK, FROG, MOLE] = [0, 1, 2, 3, 4];
  const HELPERS = ['hedgehog', 'butterfly', 'duck', 'frog', 'mole'];

  /** One random number from 0 to 1 for these three whole numbers. */
  function noise(a, b, c) {
    let t = (Math.imul(a, 0x9E3779B1) ^ Math.imul(b + 1, 0x85EBCA6B) ^ Math.imul(c + 1, 0xC2B2AE35)) | 0;
    t = Math.imul(t ^ (t >>> 15), 0x2C1B3C6D);
    t = Math.imul(t ^ (t >>> 12), 0x297A2D39);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  }

  const xOf = (c) => c % COLS;
  const yOf = (c) => Math.floor(c / COLS);
  const around = (reach) => Array.from({ length: N }, (_, c) => {
    const list = [];
    for (let e = 0; e < N; e++) if (e !== c && reach(Math.abs(xOf(e) - xOf(c)), Math.abs(yOf(e) - yOf(c)))) list.push(e);
    return list;
  });
  const NEAR = around((x, y) => x < 2 && y < 2);
  const BESIDE = around((x, y) => x + y === 1);
  const BLAST = around((x, y) => (x < 2 && y < 2) || (x + y === 2));
  const SPLASH = around((x, y) => x * x + y * y < 6);

  const isDrop = (d) => d >= 0 && d < BOX;
  const colorOf = (d) => (isDrop(d) ? d % 5 : -1);
  const powerOf = (d) => (isDrop(d) ? Math.floor(d / 5) % 5 : 0);
  const iceOf = (d) => (isDrop(d) ? Math.floor(d / 25) : 0);
  const boxOf = (d) => (d > BOX && d < NUT ? d - BOX : 0);
  /** The colour a chain can use, or -1. */
  const loose = (d) => (d >= 0 && d < 25 ? d % 5 : -1);
  const isPlain = (d) => d >= 0 && d < 5;

  /* ---------- Levels ---------- */

  // First and last row of every column, for fields that are not a full rectangle.
  const OUTLINES = [
    { top: [2, 1, 0, 0, 0, 1, 2], end: [7, 7, 7, 7, 7, 7, 7] },
    { top: [0, 0, 0, 0, 0, 0, 0], end: [5, 6, 7, 7, 7, 6, 5] },
    { top: [1, 0, 0, 1, 0, 0, 1], end: [5, 6, 7, 7, 7, 6, 5] },
    { top: [0, 0, 1, 2, 1, 0, 0], end: [7, 7, 7, 7, 7, 7, 7] },
    { top: [2, 1, 0, 0, 0, 1, 2], end: [5, 6, 7, 7, 7, 6, 5] },
    { top: [0, 0, 0, 0, 0, 0, 0], end: [7, 7, 6, 5, 6, 7, 7] },
    { top: [0, 1, 1, 0, 1, 1, 0], end: [7, 7, 7, 7, 7, 7, 7] },
  ];
  // Where boxes and ice may lie: a test per cell, always the same left and right.
  const PATTERNS = [
    (x, y) => y >= 7,
    (x, y) => y >= 6,
    (x, y) => (x === 0 || x === 6) && y > 2,
    (x, y) => x === 3 && y > 1,
    (x, y) => y >= 5 && (x + y) % 2 === 0,
    (x, y) => x > 1 && x < 5 && y > 3 && y < 7,
    (x, y) => (x === 1 || x === 5) && y > 2 && y < 7,
    (x, y) => y === 4 && x !== 3,
    (x, y) => y > 1 && Math.abs(x - 3) === y - 3,
    (x, y) => (y === 3 || y === 6) && x % 2 === 0,
    (x, y) => y >= 5 && (x < 2 || x > 4),
    (x, y) => (y === 7 && x > 0 && x < 6) || (y === 6 && x > 1 && x < 5) || (y === 5 && x === 3),
  ];
  // From which level on something takes part. On that level it always does.
  const FIRST = { box: 3, ice: 6, nut: 9, box2: 13, moss: 21, ice2: 27, box3: 36 };
  const MEET = [[4, FROG], [7, HEDGEHOG], [11, DUCK], [16, BUTTERFLY], [19, MOLE]];

  function shapeOf(level) {
    const chance = (i) => noise(level, 40 + i, 3);
    const met = MEET.filter(([from]) => level >= from).map(([, kind]) => kind);
    const fresh = MEET.find(([from]) => from === level);
    const count = Math.min(met.length, level < 11 ? 1 : level < 24 ? 2 : 2 + (level % 2));
    const helpers = met.sort((a, b) => chance(20 + a) - chance(20 + b)).filter((kind) => !fresh || kind !== fresh[1]);
    if (fresh) helpers.unshift(fresh[1]);
    helpers.length = Math.min(helpers.length, count);

    const few = level < 6 || (level % 5 === 0 && helpers.length < 3); // four colours, so longer chains
    const colors = [0, 1, 2, 3, 4].sort((a, b) => (helpers.includes(b) - helpers.includes(a)) || chance(30 + a) - chance(30 + b)).slice(0, few ? 4 : 5);

    const kinds = ['box', 'ice', 'nut', 'moss'].filter((k) => level >= FIRST[k]);
    let things = kinds.filter((k) => level === FIRST[k]);
    if (level === FIRST.box2 || level === FIRST.box3) things = ['box'];
    if (level === FIRST.ice2) things = ['ice'];
    if (!things.length && level > 3) {
      const wanted = level < 9 ? 1 : level < 20 ? 1 + (level % 2) : 1 + Math.floor(chance(1) * 2.99);
      things = kinds.sort((a, b) => chance(b.length * 7 + b.charCodeAt(0)) - chance(a.length * 7 + a.charCodeAt(0))).slice(0, wanted);
      if (things.includes('moss') && things.length === 1 && kinds.length > 1) things.push(kinds.find((k) => k !== 'moss'));
    }
    return {
      colors, helpers, things,
      jars: level < 3 || (things.length > 1 && level < 30) || things.length > 2 ? 1 : 2,
      size: Math.round(Math.min(14 + level * 0.22, 36) - things.length * 2),
      outline: level >= 12 && level % 3 !== 1 ? OUTLINES[Math.floor(chance(2) * OUTLINES.length)] : null,
      box: level === FIRST.box3 ? 3 : level < FIRST.box2 ? 1 : level === FIRST.box2 ? 2 : 1 + Math.floor(chance(3) * (level < FIRST.box3 ? 1.99 : 2.6)),
      ice: level < FIRST.ice2 ? 1 : level === FIRST.ice2 ? 2 : 1 + Math.floor(chance(4) * 1.8),
      boxes: Math.floor(chance(5) * PATTERNS.length),
      frost: Math.floor(chance(6) * PATTERNS.length),
      more: level > 24 && chance(8) < 0.5 ? Math.floor(chance(9) * PATTERNS.length) : -1, // a second lot of boxes, always light ones
      nuts: level === FIRST.nut ? 2 : 2 + Math.floor(chance(7) * 2.99),
    };
  }

  const shapes = new Map();
  function known(level) {
    if (!shapes.has(level)) shapes.set(level, shapeOf(level));
    return shapes.get(level);
  }

  /** What rains into column x as number n; the first ROWS of them are the start. */
  function rain(level, x, n) {
    const { colors } = known(level);
    const color = colors[Math.floor(noise(level * 17 + 3, n, x) * colors.length)];
    if (n < ROWS || level < 8) return color;
    const luck = noise(level * 31 + 7, x, n); // now and then a present falls from the sky
    return color + 5 * (luck < 0.006 ? BOMB : luck < 0.012 ? ROW : luck < 0.018 ? COLUMN : 0);
  }

  function createLevel(level) {
    const shape = known(level);
    const { outline, things } = shape;
    const cells = Array.from({ length: N }, (_, c) => {
      const [x, y] = [xOf(c), yOf(c)];
      return outline && (y < outline.top[x] || y > outline.end[x]) ? NONE : rain(level, x, ROWS - 1 - y);
    });
    const inside = (test) => cells.map((_, c) => c).filter((c) => cells[c] !== NONE && test(xOf(c), yOf(c)));
    if (things.includes('ice')) for (const c of inside(PATTERNS[shape.frost])) cells[c] += 25 * shape.ice;
    if (things.includes('box')) {
      const pattern = things.includes('ice') && shape.boxes === shape.frost ? (shape.boxes + 5) % PATTERNS.length : shape.boxes;
      if (shape.more >= 0) for (const c of inside(PATTERNS[shape.more])) if (isPlain(cells[c])) cells[c] = BOX + 1;
      for (const c of inside(PATTERNS[pattern])) cells[c] = BOX + shape.box;
    }
    if (things.includes('moss')) {
      const spots = inside((x, y) => y > 3).filter((c) => isPlain(cells[c])).sort((a, b) => noise(level, 71, a) - noise(level, 71, b));
      for (const c of spots.slice(0, 3)) cells[c] = MOSS;
    }
    if (things.includes('nut')) {
      const columns = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => noise(level, 72, a) - noise(level, 72, b)).slice(0, shape.nuts);
      for (const x of columns) cells[inside((u) => u === x)[0]] = NUT;
    }
    const need = [0, 0, 0, 0, 0];
    const wanted = shape.colors.slice().sort((a, b) => noise(level, 57, a) - noise(level, 57, b)).slice(0, shape.jars);
    wanted.forEach((c, i) => { need[c] = shape.size + Math.floor(noise(level, 58, i) * 5) - 2; });
    const start = { level, cells, fed: new Array(COLS).fill(ROWS), need, help: shape.helpers.map((kind) => ({ kind, n: 0 })), winds: 0 };
    blow(start);
    return { number: level, start, shape };
  }

  /** What is left to do: { colors, box, ice, nut, moss }. */
  function goals({ cells, need }) {
    const left = { colors: need, box: 0, ice: 0, nut: 0, moss: 0 };
    for (const d of cells) {
      if (boxOf(d)) left.box++;
      else if (iceOf(d)) left.ice++;
      else if (d === NUT) left.nut++;
      else if (d === MOSS) left.moss++;
    }
    return left;
  }

  function isDone(state) {
    return state.need.every((n) => n <= 0) && state.cells.every((d) => d === NONE || d < 25);
  }

  /* ---------- Playing ---------- */

  /** Whether these cells can be linked as they are. */
  function canChain(state, chain) {
    const color = loose(state.cells[chain[0]]);
    return chain.length >= SHORTEST && color >= 0 && new Set(chain).size === chain.length
      && chain.every((c, i) => loose(state.cells[c]) === color && (!i || NEAR[c].includes(chain[i - 1])));
  }

  /** Whether any chain is left. */
  function hasChain({ cells }) {
    return cells.some((d, c) => loose(d) >= 0 && NEAR[c].filter((e) => loose(cells[e]) === loose(d)).length > 1);
  }

  /** Without a chain left, the wind mixes the loose drops until there is one. */
  function blow(state) {
    if (hasChain(state)) return false;
    const { cells } = state;
    const spots = cells.map((_, c) => c).filter((c) => loose(cells[c]) >= 0);
    for (let round = 0; round < 400 && !hasChain(state); round++) {
      state.winds++;
      for (let i = spots.length - 1; i > 0; i--) {
        const j = Math.floor(noise(state.level + 5000, state.winds, i) * (i + 1));
        [cells[spots[i]], cells[spots[j]]] = [cells[spots[j]], cells[spots[i]]];
      }
      // Too few of a kind: then the wind also changes colours.
      if (round > 40) for (const c of spots) cells[c] = known(state.level).colors[Math.floor(noise(state.level + 6000, state.winds, c) * 2)];
    }
    return true;
  }

  /** The power a chain leaves at its end, or 0. */
  function giftOf(chain) {
    const [, power] = GIFTS.find(([n]) => chain.length >= n) || [0, 0];
    if (power !== ROW) return power;
    const [a, b] = chain.slice(-2);
    return xOf(a) === xOf(b) || (yOf(a) !== yOf(b) && xOf(b) % 2) ? COLUMN : ROW;
  }

  const reachOf = (cells, c, power) => {
    if (power === ROW) return cells.map((_, e) => e).filter((e) => yOf(e) === yOf(c) && e !== c);
    if (power === COLUMN) return cells.map((_, e) => e).filter((e) => xOf(e) === xOf(c) && e !== c);
    if (power === BOMB) return BLAST[c];
    return cells.map((_, e) => e).filter((e) => e !== c && colorOf(cells[e]) === colorOf(cells[c]));
  };

  /**
   * Strikes cells one after another and lets powers go off. `strikes` are { cell, at, whole }: `at`
   * is when, for the picture; `whole` strikes also take loose drops, others only hurt boxes and such.
   * Works on `cells` and tells what went and what was hit.
   */
  function strike(cells, strikes) {
    const gone = new Map();
    const hits = [];
    const fires = [];
    for (const { cell, at, whole } of strikes) { // grows while powers go off
      const d = cells[cell];
      if (d === NONE || d === NUT || gone.has(cell)) continue;
      if (boxOf(d) > 1 || iceOf(d)) {
        cells[cell] = boxOf(d) ? d - 1 : d - 25;
        hits.push({ cell, drop: d, at });
        continue;
      }
      if (isDrop(d) && !whole) continue;
      gone.set(cell, { cell, drop: d, at });
      const power = powerOf(d);
      if (!power) continue;
      fires.push({ cell, power, color: colorOf(d), at });
      for (const e of reachOf(cells, cell, power)) {
        strikes.push({ cell: e, at: at + 0.06 + Math.hypot(xOf(e) - xOf(cell), yOf(e) - yOf(cell)) * 0.035, whole: true });
      }
    }
    return { gone: [...gone.values()], hits, fires };
  }

  /** Lets everything fall into the empty cells. Returns the row every cell's content came from. */
  function settle(state, empty) {
    const { cells } = state;
    const next = cells.slice();
    const from = new Array(N);
    for (let x = 0; x < COLS; x++) {
      const column = [];
      for (let y = ROWS - 1; y >= 0; y--) if (cells[y * COLS + x] !== NONE) column.push(y * COLS + x);
      const left = column.filter((c) => !empty.has(c));
      const top = yOf(column[column.length - 1]);
      column.forEach((c, i) => {
        next[c] = i < left.length ? cells[left[i]] : rain(state.level, x, state.fed[x]++);
        from[c] = i < left.length ? yOf(left[i]) : top - 1 - (i - left.length);
      });
    }
    state.cells = next;
    return from;
  }

  const bottomOf = (cells, x) => { for (let y = ROWS - 1; ; y--) if (cells[y * COLS + x] !== NONE) return y * COLS + x; };

  /** Counts what went, lets things fall and takes nuts from the bottom. Adds steps for the picture. */
  function clear(state, struck, gift) {
    const steps = [];
    let { gone } = struck;
    const { hits, fires } = struck;
    for (const { drop } of gone) {
      const color = colorOf(drop);
      if (color < 0) continue;
      state.need[color] = Math.max(0, state.need[color] - 1);
      for (const helper of state.help) if (helper.kind === color) helper.n = Math.min(FULL, helper.n + 1);
    }
    const empty = new Set(gone.map(({ cell }) => cell));
    if (gift) { state.cells[gift.cell] = gift.drop; empty.delete(gift.cell); }
    steps.push({ gone, hits, fires, gift, from: settle(state, empty), cells: state.cells.slice(), need: state.need.slice() });
    for (;;) {
      const nuts = [];
      for (let x = 0; x < COLS; x++) { const c = bottomOf(state.cells, x); if (state.cells[c] === NUT) nuts.push(c); }
      if (!nuts.length) break;
      gone = nuts.map((cell) => ({ cell, drop: NUT, at: 0 }));
      steps.push({ gone, hits: [], fires: [], from: settle(state, new Set(nuts)), cells: state.cells.slice(), need: state.need.slice() });
    }
    return steps;
  }

  const copy = (state) => ({ ...state, cells: state.cells.slice(), fed: state.fed.slice(), need: state.need.slice(), help: state.help.map((h) => ({ ...h })) });

  /** Every chain that leaves the moss alone lets it take one more cell. */
  function grow(state) {
    const { cells } = state;
    const spots = cells.map((_, c) => c).filter((c) => isPlain(cells[c]) && BESIDE[c].some((e) => cells[e] === MOSS));
    if (!spots.length || cells.filter((d) => d === MOSS).length > 14) return -1;
    const fallen = state.fed.reduce((a, b) => a + b, 0);
    const cell = spots[Math.floor(noise(state.level + 7000, fallen, spots.length) * spots.length)];
    cells[cell] = MOSS;
    return cell;
  }

  /**
   * Takes a chain away. Returns the new state and `steps` to show one after another:
   *   gone, hits, fires, gift   what happened and when
   *   from                      for every cell the row its content came from
   *   cells, need               how things are after this step
   * `grown` is where moss has grown or -1, `blown` whether the wind mixed the drops afterwards.
   */
  function collect(before, chain) {
    const state = copy(before);
    const power = giftOf(chain);
    const last = chain[chain.length - 1];
    const gift = power && !powerOf(state.cells[last]) ? { cell: last, drop: loose(state.cells[last]) + 5 * power } : null;
    const strikes = chain.map((cell, i) => ({ cell, at: i * 0.025, whole: true }));
    const beside = new Set(chain.flatMap((c) => BESIDE[c]));
    for (const cell of beside) if (!chain.includes(cell)) strikes.push({ cell, at: 0.1, whole: false });
    const struck = strike(state.cells, strikes);
    const hadMoss = before.cells.includes(MOSS);
    const steps = clear(state, struck, gift);
    const grown = hadMoss && !struck.gone.some(({ drop }) => drop === MOSS) ? grow(state) : -1;
    return finish(state, steps, grown);
  }

  function finish(state, steps, grown = -1) {
    const blown = !isDone(state) && blow(state);
    return { state, steps, grown, blown };
  }

  /* ---------- Helpers ---------- */

  const isReady = (helper) => helper.n >= FULL;

  /** How much good it does to strike a cell. */
  function worth(state, c) {
    const d = state.cells[c];
    if (d === MOSS) return 6;
    if (boxOf(d)) return 5;
    if (iceOf(d)) return 4;
    if (!isDrop(d)) return 0;
    return (state.need[colorOf(d)] > 0 ? 2 : 0.5) + (powerOf(d) ? 4 : 0);
  }

  /** The cell for which `value` is highest. */
  function top(cells, value) {
    let best = -1;
    let most = -Infinity;
    cells.forEach((d, c) => {
      if (d === NONE) return;
      const v = value(c);
      if (v > most + 1e-9) { most = v; best = c; }
    });
    return best;
  }

  /**
   * Lets helper i do its trick. Costs no move. The result is like that of collect(), and also tells
   * which cells the helper touched (`touched`) and which changed without going away (`changed`).
   */
  function help(before, i) {
    const state = copy(before);
    const { cells } = state;
    const { kind } = state.help[i];
    state.help[i].n = 0;
    let touched = [];
    if (kind === FROG || kind === BUTTERFLY) {
      if (kind === FROG) { // paints a block of drops in its own colour
        const fits = (e) => isPlain(cells[e]);
        const centre = top(cells, (c) => (fits(c) ? 3 : 0) + NEAR[c].filter(fits).length * 2 - NEAR[c].filter((e) => cells[e] === FROG).length
          + NEAR[c].filter((e) => cells[e] >= 25).length * 1.2);
        touched = [centre, ...NEAR[centre]].filter(fits);
        for (const c of touched) cells[c] = FROG;
      } else { // turns three drops into powers
        const spots = cells.map((_, c) => c).filter((c) => isPlain(cells[c]));
        const rank = (c) => (state.need[cells[c]] > 0 ? 0 : 1) + noise(state.level + 8000, state.fed[xOf(c)], c)
          - (NEAR[c].filter((e) => cells[e] === cells[c]).length > 1 ? 1 : 0);
        touched = spots.sort((a, b) => rank(a) - rank(b)).slice(0, 3);
        touched.forEach((c, k) => { cells[c] += 5 * [BOMB, ROW, COLUMN][k]; });
      }
      return { ...finish(state, []), kind, touched, changed: true };
    }
    if (kind === HEDGEHOG) { // shoots its spines at the most useful things
      const order = cells.map((_, c) => c).filter((c) => cells[c] !== NONE && cells[c] !== NUT)
        .sort((a, b) => worth(state, b) - worth(state, a) || noise(state.level, 81, a) - noise(state.level, 81, b));
      touched = order.slice(0, 8);
    } else if (kind === DUCK) { // jumps in where it is best
      const centre = top(cells, (c) => worth(state, c) + SPLASH[c].reduce((sum, e) => sum + worth(state, e), 0));
      touched = [centre, ...SPLASH[centre]];
    } else { // the mole digs away the two lowest rows
      for (let x = 0; x < COLS; x++) { const c = bottomOf(cells, x); touched.push(c, c - COLS); }
    }
    const own = state.help[i];
    const steps = clear(state, strike(cells, touched.map((cell, k) => ({ cell, at: kind === HEDGEHOG ? k * 0.05 : 0.02 * k, whole: true }))), null);
    own.n = 0; // no charging itself
    return { ...finish(state, steps), kind, touched, changed: false };
  }

  /* ---------- Computer player ---------- */

  /** Good chains: for every patch of one colour, the longest lines found through it. */
  function chains(state) {
    const colors = state.cells.map(loose);
    const seen = new Uint8Array(N);
    const found = [];
    for (let s = 0; s < N; s++) {
      const color = colors[s];
      if (seen[s] || color < 0) continue;
      const patch = [s];
      seen[s] = 1;
      for (const c of patch) for (const e of NEAR[c]) if (!seen[e] && colors[e] === color) { seen[e] = 1; patch.push(e); }
      if (patch.length < SHORTEST) continue;
      const lines = [];
      for (const begin of patch) { // always go where the fewest ways out are left
        const used = new Set([begin]);
        const line = [begin];
        for (let at = begin; ;) {
          let next = -1;
          let fewest = 9;
          for (const e of NEAR[at]) {
            if (used.has(e) || colors[e] !== color) continue;
            let ways = 0;
            for (const f of NEAR[e]) if (colors[f] === color && !used.has(f)) ways++;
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
      if (!lines.length) continue;
      const [first] = lines;
      found.push(first);
      const other = lines.find((l) => l.length >= 6 && l[l.length - 1] !== first[first.length - 1]);
      if (other) found.push(other);
      const apart = patch.length > first.length + 2 && lines.find((l) => l.every((c) => !first.includes(c)));
      if (apart) found.push(apart);
    }
    return found;
  }

  /** How good a field looks: little left to do, presents ready and big patches of what is needed. */
  function rate(state) {
    let value = 0;
    for (const n of state.need) value -= n * 3 + (n > 0 ? 6 : 0);
    for (const h of state.help) value += h.n * 0.8 + (isReady(h) ? 4 : 0);
    const { cells } = state;
    for (let c = 0; c < N; c++) {
      const d = cells[c];
      if (d === NONE) continue;
      if (d === MOSS) { value -= 14; continue; }
      if (boxOf(d)) { value -= 5 + 6 * boxOf(d); continue; }
      if (iceOf(d)) { value -= 3 + 6 * iceOf(d); continue; }
      if (d === NUT) { value -= 14 + (yOf(bottomOf(cells, xOf(c))) - yOf(c)) * 4; continue; }
      const power = powerOf(d);
      if (power) value += [0, 7, 7, 9, 12][power];
      let same = 0;
      for (const e of NEAR[c]) if (loose(cells[e]) === d % 5) same++;
      value += same * (state.need[d % 5] > 0 ? 0.5 : 0.25);
    }
    return value;
  }

  /** Looks for few moves that finish the level: chains (lists of cells) and { helper: number }. */
  function findRoute(start, width = 10) {
    let beam = [{ state: start, route: [], value: 0 }];
    for (let depth = 0; depth < 120; depth++) {
      const next = [];
      const tried = new Set();
      for (const { state, route } of beam) {
        const add = (move, result) => {
          const key = result.state.cells.join();
          if (tried.has(key)) return false;
          tried.add(key);
          next.push({ state: result.state, route: route.concat([move]), value: rate(result.state) });
          return isDone(result.state);
        };
        for (let i = 0; i < state.help.length; i++) if (isReady(state.help[i]) && add({ helper: i }, help(state, i))) return next[next.length - 1].route;
        for (const chain of chains(state)) if (add(chain, collect(state, chain))) return next[next.length - 1].route;
      }
      next.sort((a, b) => b.value - a.value);
      beam = next.slice(0, width);
    }
    return null;
  }
  const lengthOf = (route) => route.filter(Array.isArray).length;

  return {
    COLS, ROWS, N, NONE, ROW, COLUMN, BOMB, SUN, BOX, NUT, MOSS, SHORTEST, GIFTS, FULL, NAMES, HELPERS, NEAR, FIRST, MEET,
    isDrop, colorOf, powerOf, iceOf, boxOf, loose, createLevel, goals, isDone, canChain, hasChain, giftOf, collect, isReady, help, chains, findRoute, lengthOf,
  };
});
