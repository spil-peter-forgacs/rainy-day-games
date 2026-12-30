/*
 * Rules and computer player of Puddle Blocks Deluxe, without any drawing.
 *
 * Blocks fill COLS x ROWS cells, row by row from the top; some levels leave out cells at the top or
 * the bottom of a column. Tapping two or more touching blocks of one colour takes them away, the
 * rest falls and new blocks come in from above. What comes in depends only on the level, the column
 * and how much has fallen there, so the same taps always give the same result.
 *
 * A cell is one number:
 *   -1                     nothing, outside the field
 *   colour + 25 * layers   a block, perhaps inside a bubble of one or two layers
 *   BOX + 1 to 3           a box that needs so many hits
 *   DUCK                   falls down and is collected at the bottom
 *   ROW, COLUMN, BOMB      presents that go off when tapped
 *   SUN + colour           takes all blocks of that colour
 * `floor` has a second number per cell: how many layers of puddle lie below it.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 8;
  const ROWS = 9;
  const N = COLS * ROWS;
  const NONE = -1;
  const [BOX, DUCK, ROW, COLUMN, BOMB, SUN] = [100, 110, 201, 202, 203, 210];
  const GIFTS = [[9, SUN], [7, BOMB], [5, ROW]]; // what a group this big leaves behind
  const NAMES = ['red', 'yellow', 'blue', 'aqua', 'purple'];

  /** One random number from 0 to 1 for these three whole numbers. */
  function noise(a, b, c) {
    let t = (Math.imul(a, 0x9E3779B1) ^ Math.imul(b + 1, 0x85EBCA6B) ^ Math.imul(c + 1, 0xC2B2AE35)) | 0;
    t = Math.imul(t ^ (t >>> 15), 0x2C1B3C6D);
    t = Math.imul(t ^ (t >>> 12), 0x297A2D39);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  }

  const xOf = (c) => c % COLS;
  const yOf = (c) => Math.floor(c / COLS);
  const ALL = Array.from({ length: N }, (_, c) => c);
  const around = (reach) => ALL.map((c) => ALL.filter((e) => e !== c && reach(Math.abs(xOf(e) - xOf(c)), Math.abs(yOf(e) - yOf(c)))));
  const BESIDE = around((x, y) => x + y === 1);
  const AROUND = around((x, y) => x < 2 && y < 2);

  const isBlock = (d) => d >= 0 && d < BOX;
  const isGift = (d) => d > 200;
  const colorOf = (d) => (isBlock(d) ? d % 5 : d >= SUN ? d - SUN : -1);
  const bubbleOf = (d) => (isBlock(d) ? Math.floor(d / 25) : 0);
  const boxOf = (d) => (d > BOX && d < DUCK ? d - BOX : 0);
  /** The colour a tap can use, or -1. */
  const loose = (d) => (d >= 0 && d < 5 ? d : -1);

  /* ---------- Levels ---------- */

  // First and last row of every column, for fields that are not a full rectangle.
  const OUTLINES = [
    { top: [2, 1, 0, 0, 0, 0, 1, 2], end: [8, 8, 8, 8, 8, 8, 8, 8] },
    { top: [0, 0, 0, 0, 0, 0, 0, 0], end: [6, 7, 8, 8, 8, 8, 7, 6] },
    { top: [1, 0, 0, 1, 1, 0, 0, 1], end: [5, 6, 7, 8, 8, 7, 6, 5] },
    { top: [2, 1, 0, 0, 0, 0, 1, 2], end: [6, 7, 8, 8, 8, 8, 7, 6] },
    { top: [0, 0, 1, 2, 2, 1, 0, 0], end: [8, 8, 8, 8, 8, 8, 8, 8] },
    { top: [0, 0, 0, 0, 0, 0, 0, 0], end: [8, 8, 7, 6, 6, 7, 8, 8] },
    { top: [1, 0, 1, 0, 0, 1, 0, 1], end: [8, 8, 8, 8, 8, 8, 8, 8] },
  ];
  // Where things may lie, always the same left and right. `x` counts from the nearest side.
  const PATTERNS = [
    (x, y) => y >= 8,
    (x, y) => y >= 7,
    (x, y) => x === 0 && y > 2,
    (x, y) => x === 3 && y > 2,
    (x, y) => y >= 6 && (x + y) % 2 === 0,
    (x, y) => x > 1 && y > 3 && y < 7,
    (x, y) => x === 1 && y > 2 && y < 8,
    (x, y) => y === 5 && x < 3,
    (x, y) => y > 2 && x === y - 3,
    (x, y) => (y === 4 || y === 7) && x % 2 === 0,
    (x, y) => y >= 6 && x < 2,
    (x, y) => (y === 8 && x > 0) || (y === 7 && x > 1) || (y === 6 && x > 2),
    (x, y) => y > 3 && y < 8 && (x === 1 || y === 4 || y === 7) && x > 0,
  ];
  // From which level on something takes part. On that level it always does.
  const FIRST = { box: 3, puddle: 6, duck: 9, bubble: 13, box2: 17, puddle2: 22, box3: 28 };

  function shapeOf(level) {
    const chance = (i) => noise(level, 40 + i, 9);
    const kinds = ['box', 'puddle', 'duck', 'bubble'].filter((k) => level >= FIRST[k]);
    let things = kinds.filter((k) => level === FIRST[k]);
    if (level === FIRST.box2 || level === FIRST.box3) things = ['box'];
    if (level === FIRST.puddle2) things = ['puddle'];
    if (!things.length && level > 3) {
      const wanted = level < 9 ? 1 : level < 18 ? 1 + (level % 2) : 1 + Math.floor(chance(1) * 2.99);
      things = kinds.sort((a, b) => chance(b.length * 7 + b.charCodeAt(0)) - chance(a.length * 7 + a.charCodeAt(0))).slice(0, wanted);
    }
    const few = level < 10 || level % 3 === 0 || things.length > 2;
    return {
      things,
      colors: [0, 1, 2, 3, 4].sort((a, b) => chance(30 + a) - chance(30 + b)).slice(0, few ? 4 : 5),
      goals: level < 3 ? 1 : things.length > 2 ? 0 : things.length > 1 ? 1 : 2,
      size: Math.round(Math.min(15 + level * 0.2, 34) - things.length * 2),
      outline: level >= 11 && level % 3 !== 1 ? OUTLINES[Math.floor(chance(2) * OUTLINES.length)] : null,
      box: level === FIRST.box3 ? 3 : level < FIRST.box2 ? 1 : level === FIRST.box2 ? 2 : 1 + Math.floor(chance(3) * (level < FIRST.box3 ? 1.99 : 2.6)),
      layers: level < FIRST.puddle2 || things.length > 2 ? 1 : level === FIRST.puddle2 ? 2 : 1 + Math.floor(chance(4) * 1.8),
      boxes: Math.floor(chance(5) * PATTERNS.length),
      more: level > 24 && chance(8) < 0.4 ? Math.floor(chance(9) * PATTERNS.length) : -1, // a second lot of boxes, light ones
      wet: Math.floor(chance(6) * PATTERNS.length),
      wet2: level > 14 ? Math.floor(chance(10) * PATTERNS.length) : -1,
      soap: Math.floor(chance(11) * PATTERNS.length),
      ducks: level === FIRST.duck ? 2 : 2 + Math.floor(chance(7) * 2.99),
    };
  }

  const shapes = new Map();
  function known(level) {
    if (!shapes.has(level)) shapes.set(level, shapeOf(level));
    return shapes.get(level);
  }

  /** What falls into column x as number n; the first ROWS of them are the start. */
  function rain(level, x, n) {
    const { colors } = known(level);
    return colors[Math.floor(noise(level * 17 + 5, n, x) * colors.length)];
  }

  function createLevel(level) {
    const shape = known(level);
    const { outline, things } = shape;
    const cells = ALL.map((c) => {
      const [x, y] = [xOf(c), yOf(c)];
      return outline && (y < outline.top[x] || y > outline.end[x]) ? NONE : rain(level, x, ROWS - 1 - y);
    });
    const inside = (i) => (i < 0 ? [] : ALL.filter((c) => cells[c] !== NONE && PATTERNS[i](Math.min(xOf(c), COLS - 1 - xOf(c)), yOf(c))));
    const other = (i, taken) => (i === taken ? (i + 5) % PATTERNS.length : i);
    const floor = new Array(N).fill(0);
    if (things.includes('puddle')) for (const c of inside(shape.wet).concat(inside(shape.wet2))) floor[c] = shape.layers;
    if (things.includes('bubble')) for (const c of inside(shape.soap)) cells[c] += 25;
    if (things.includes('box')) {
      const pattern = other(shape.boxes, things.includes('bubble') ? shape.soap : -1);
      for (const c of inside(shape.more)) if (loose(cells[c]) >= 0) cells[c] = BOX + 1;
      for (const c of inside(pattern)) cells[c] = BOX + shape.box;
    }
    if (things.includes('duck')) {
      const columns = [0, 1, 2, 3, 4, 5, 6, 7].sort((a, b) => noise(level, 72, a) - noise(level, 72, b)).slice(0, shape.ducks);
      for (const x of columns) cells[ALL.find((c) => xOf(c) === x && cells[c] !== NONE)] = DUCK;
    }
    const need = [0, 0, 0, 0, 0];
    const wanted = shape.colors.slice().sort((a, b) => noise(level, 57, a) - noise(level, 57, b)).slice(0, shape.goals);
    wanted.forEach((c, i) => { need[c] = shape.size + Math.floor(noise(level, 58, i) * 5) - 2; });
    const start = { level, cells, floor, fed: new Array(COLS).fill(ROWS), need, winds: 0 };
    blow(start);
    return { number: level, start, shape };
  }

  /** What is left to do: { colors, box, bubble, duck, puddle }. */
  function goals({ cells, floor, need }) {
    const left = { colors: need, box: 0, bubble: 0, duck: 0, puddle: 0 };
    for (const d of cells) {
      if (boxOf(d)) left.box++;
      else if (bubbleOf(d)) left.bubble++;
      else if (d === DUCK) left.duck++;
    }
    for (const f of floor) if (f) left.puddle++;
    return left;
  }

  function isDone(state) {
    return state.need.every((n) => n <= 0) && state.floor.every((f) => !f) && state.cells.every((d) => d === NONE || d < 25 || isGift(d));
  }

  /* ---------- Playing ---------- */

  /** Cells that go together with this one: blocks of its colour, or presents. */
  function groupAt({ cells }, cell) {
    const d = cells[cell];
    const fits = isGift(d) ? isGift : (e) => loose(e) === d;
    if (!isGift(d) && loose(d) < 0) return [];
    const group = [cell];
    const seen = new Set(group);
    for (const c of group) for (const e of BESIDE[c]) if (!seen.has(e) && fits(cells[e])) { seen.add(e); group.push(e); }
    return group;
  }
  const canTap = (state, cell) => cell >= 0 && (isGift(state.cells[cell]) || groupAt(state, cell).length > 1);

  const hasMove = ({ cells }) => cells.some((d, c) => isGift(d) || (loose(d) >= 0 && BESIDE[c].some((e) => cells[e] === d)));

  /** Without a move left, the wind mixes the loose blocks until there is one. */
  function blow(state) {
    if (hasMove(state)) return false;
    const { cells } = state;
    const spots = ALL.filter((c) => loose(cells[c]) >= 0);
    for (let round = 0; round < 400 && !hasMove(state); round++) {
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

  /** The present a group of this size and shape leaves behind, or 0. */
  function giftOf(group, color) {
    const [, gift] = GIFTS.find(([n]) => group.length >= n) || [0, 0];
    if (gift === SUN) return SUN + color;
    if (gift !== ROW) return gift;
    const spread = (f) => Math.max(...group.map(f)) - Math.min(...group.map(f));
    return spread(xOf) > spread(yOf) ? COLUMN : ROW; // it shoots where the group has not been
  }

  const inRow = (c, reach = 0) => ALL.filter((e) => Math.abs(yOf(e) - yOf(c)) <= reach);
  const inColumn = (c, reach = 0) => ALL.filter((e) => Math.abs(xOf(e) - xOf(c)) <= reach);
  const within = (c, r) => ALL.filter((e) => Math.abs(xOf(e) - xOf(c)) <= r && Math.abs(yOf(e) - yOf(c)) <= r);

  /**
   * Strikes cells one after another and lets presents go off. `strikes` are { cell, at, whole }:
   * `at` is when, for the picture; `whole` strikes also take loose blocks, others only hurt boxes
   * and bubbles. Works on the state and tells what went, what was hit and what dried up.
   */
  function strike(state, strikes, fires = []) {
    const { cells, floor } = state;
    const gone = new Map();
    const hits = [];
    const dried = [];
    const wiped = new Set();
    for (const { cell, at, whole } of strikes) { // grows while presents go off
      const d = cells[cell];
      if (d === NONE) continue;
      if (whole && floor[cell] && !wiped.has(cell)) { floor[cell]--; dried.push({ cell, left: floor[cell], at }); }
      if (whole) wiped.add(cell);
      if (d === DUCK || gone.has(cell)) continue;
      if (boxOf(d) > 1 || bubbleOf(d)) {
        cells[cell] = boxOf(d) ? d - 1 : d - 25;
        hits.push({ cell, drop: d, at });
        continue;
      }
      if (!boxOf(d) && !whole) continue;
      gone.set(cell, { cell, drop: d, at });
      if (isGift(d)) strikes.push(...explode(state, cell, d, at, fires));
    }
    return { gone: [...gone.values()], hits, dried, fires };
  }

  const spread = (from, list, at) => list.filter((e) => e !== from)
    .map((e) => ({ cell: e, at: at + 0.06 + Math.hypot(xOf(e) - xOf(from), yOf(e) - yOf(from)) * 0.035, whole: true }));

  /** What one present strikes. */
  function explode({ cells }, cell, gift, at, fires) {
    fires.push({ cell, power: gift >= SUN ? SUN : gift, color: colorOf(gift), at, size: 0 });
    if (gift === ROW) return spread(cell, inRow(cell), at);
    if (gift === COLUMN) return spread(cell, inColumn(cell), at);
    if (gift === BOMB) return spread(cell, within(cell, 1), at);
    return spread(cell, ALL.filter((e) => isBlock(cells[e]) && colorOf(cells[e]) === colorOf(gift)), at);
  }

  /** Presents that touch go off together, and more strongly. The two strongest count. */
  function combine(state, cell, group, fires) {
    const { cells } = state;
    const rank = (d) => (d >= SUN ? 3 : d === BOMB ? 2 : 1);
    const [a, b] = group.map((c) => cells[c]).sort((p, q) => rank(q) - rank(p));
    const fire = (power, size, color = -1) => fires.push({ cell, power, color, at: 0, size });
    if (rank(b) === 3) { fire(SUN, 2, colorOf(a)); return spread(cell, ALL, 0); }
    if (rank(a) === 3) { // every block of the colour becomes such a present and goes off
      const color = colorOf(a);
      const list = ALL.filter((e) => isBlock(cells[e]) && colorOf(cells[e]) === color);
      fire(SUN, 1, color);
      list.forEach((e, i) => { if (!bubbleOf(cells[e])) cells[e] = b === BOMB ? BOMB : i % 2 ? ROW : COLUMN; });
      return spread(cell, list, 0.1).map((s) => ({ ...s, color }));
    }
    if (rank(b) === 2) { fire(BOMB, 1); return spread(cell, within(cell, 2), 0); }
    if (rank(a) === 2) { fire(ROW, 1); fire(COLUMN, 1); return spread(cell, inRow(cell, 1).concat(inColumn(cell, 1)), 0); }
    fire(ROW, 0);
    fire(COLUMN, 0);
    return spread(cell, inRow(cell).concat(inColumn(cell)), 0);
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
  const copy = (state) => ({ ...state, cells: state.cells.slice(), floor: state.floor.slice(), fed: state.fed.slice(), need: state.need.slice() });

  /**
   * Taps a cell. Returns null when nothing happens there, or the new state and `steps` to show one
   * after another:
   *   gone, hits, dried, fires, gift   what happened and when
   *   from                             for every cell the row its content came from
   *   cells, need                      how things are after this step
   * `blown` tells whether the wind mixed the blocks afterwards.
   */
  function tap(before, cell) {
    if (!canTap(before, cell)) return null;
    const state = copy(before);
    const group = groupAt(state, cell);
    const color = loose(state.cells[cell]);
    const fires = [];
    let struck;
    let gift = null;
    const near = (c) => Math.hypot(xOf(c) - xOf(cell), yOf(c) - yOf(cell)) * 0.02;
    if (color < 0 && group.length === 1) struck = strike(state, [{ cell, at: 0, whole: true }], fires);
    else if (color < 0) {
      const more = combine(state, cell, group, fires);
      const used = group.map((c) => ({ cell: c, drop: state.cells[c], at: near(c) }));
      for (const c of group) state.cells[c] = 4; // they are used up, whatever they were
      struck = strike(state, [...group.map((c) => ({ cell: c, at: near(c), whole: true })), ...more], fires);
      const own = new Set(group);
      struck.gone = used.concat(struck.gone.filter((g) => !own.has(g.cell)));
      // What a sun turned into a present still counts as a block of its colour.
      const turned = new Map(more.filter((s) => s.color !== undefined).map((s) => [s.cell, s.color]));
      for (const g of struck.gone) if (turned.has(g.cell) && isGift(g.drop)) g.was = turned.get(g.cell);
    } else {
      const left = giftOf(group, color);
      if (left) gift = { cell, drop: left };
      const strikes = group.map((c) => ({ cell: c, at: near(c), whole: true }));
      const beside = new Set(group.flatMap((c) => BESIDE[c]));
      for (const c of beside) if (!group.includes(c)) strikes.push({ cell: c, at: 0.06, whole: false });
      struck = strike(state, strikes, fires);
    }

    const steps = [];
    for (const { drop, was } of struck.gone) {
      const c = was ?? (isBlock(drop) ? colorOf(drop) : -1);
      if (c >= 0) state.need[c] = Math.max(0, state.need[c] - 1);
    }
    const empty = new Set(struck.gone.map((g) => g.cell));
    if (gift) { state.cells[cell] = gift.drop; empty.delete(cell); }
    steps.push({ ...struck, gift, from: settle(state, empty), cells: state.cells.slice(), need: state.need.slice() });
    for (;;) {
      const ducks = [];
      for (let x = 0; x < COLS; x++) { const c = bottomOf(state.cells, x); if (state.cells[c] === DUCK) ducks.push(c); }
      if (!ducks.length) break;
      const gone = ducks.map((c) => ({ cell: c, drop: DUCK, at: 0 }));
      steps.push({ gone, hits: [], dried: [], fires: [], from: settle(state, new Set(ducks)), cells: state.cells.slice(), need: state.need.slice() });
    }
    return { state, steps, blown: !isDone(state) && blow(state) };
  }

  /* ---------- Computer player ---------- */

  /** One cell to tap for every group and present. For big groups two, as the present stays there. */
  function taps(state) {
    const seen = new Set();
    const found = [];
    state.cells.forEach((d, c) => {
      if (seen.has(c) || (loose(d) < 0 && !isGift(d))) return;
      const group = groupAt(state, c);
      for (const e of group) seen.add(e);
      if (!isGift(d) && group.length < 2) return;
      found.push(c);
      if (group.length > 4 || (isGift(d) && group.length > 1)) found.push(group[group.length - 1]);
    });
    return found;
  }

  /** How good a field looks: little left to do, presents ready and big groups of what is needed. */
  function rate(state, tidy) {
    let value = 0;
    for (const n of state.need) value -= n * 4 + (n > 0 ? 10 : 0);
    const { cells, floor } = state;
    const work = (c) => (floor[c] > 0 || boxOf(cells[c]) || bubbleOf(cells[c]) ? 1 : 0);
    let gifts = 0;
    let neat = 0;
    const covered = new Set(); // cells that a present could reach right now
    let total = 0;
    for (let c = 0; c < N; c++) total += work(c);
    const few = total && total < 7 ? 3 : 1; // the last ones are the hardest
    for (let c = 0; c < N; c++) {
      const d = cells[c];
      if (d === NONE) continue;
      if (floor[c]) value -= 6 + 14 * floor[c];
      if (boxOf(d)) { value -= 6 + 14 * boxOf(d); continue; }
      if (bubbleOf(d)) { value -= 20; continue; }
      if (d === DUCK) { value -= 24 + (yOf(bottomOf(cells, xOf(c))) - yOf(c)) * 7; continue; }
      if (isGift(d)) {
        gifts += d >= SUN ? 14 : d === BOMB ? 8 : 7;
        for (const e of BESIDE[c]) if (isGift(cells[e])) gifts += 2;
        for (const e of d === ROW ? inRow(c) : d === COLUMN ? inColumn(c) : d === BOMB ? AROUND[c] : []) if (work(e)) covered.add(e);
        continue;
      }
      let same = 0;
      for (const e of BESIDE[c]) if (cells[e] === d) same++;
      neat += same * (state.need[d] > 0 ? 0.8 : 0.4);
      if (!same) { // almost: the same colour would come beside it when something else goes
        if (total < 7 && (floor[c] || BESIDE[c].some(work))) {
          for (const e of BESIDE[c]) for (let u = e - COLS, k = 3; u >= 0 && k; u -= COLS, k--) if (cells[u] === d) value += k * 0.7;
        }
        continue;
      }
      if (floor[c]) value += 2.5 * few;
      for (const e of BESIDE[c]) if (boxOf(cells[e]) || bubbleOf(cells[e])) value += 1.5;
    }
    return value + Math.min(gifts, 24) + Math.min(neat, total && total < 7 ? tidy : 30) + covered.size * few * 1.5; // presents are there to be used
  }

  /** Follows the `width` best fields at a time until the level is done. */
  function search(start, width, tidy, most) {
    let beam = [{ state: start, route: [], value: 0 }];
    for (let depth = 0; depth < most; depth++) {
      const next = [];
      const tried = new Set();
      for (const { state, route } of beam) {
        for (const cell of taps(state)) {
          const after = tap(state, cell).state;
          const way = route.concat(cell);
          if (isDone(after)) return way;
          const key = after.cells.join() + after.floor.join('');
          if (tried.has(key)) continue;
          tried.add(key);
          next.push({ state: after, route: way, value: rate(after, tidy) });
        }
      }
      next.sort((a, b) => b.value - a.value);
      beam = next.slice(0, width);
    }
    return null;
  }

  /** Looks for few taps that finish the level, once saving up big groups and once not. */
  function findRoute(start, width = 8) {
    const first = search(start, width, 8, 120);
    const second = search(start, width, 30, first ? first.length : 200);
    return second || first || search(start, width * 4, 15, 300);
  }

  return {
    COLS, ROWS, N, NONE, BOX, DUCK, ROW, COLUMN, BOMB, SUN, GIFTS, NAMES, FIRST,
    isBlock, isGift, colorOf, bubbleOf, boxOf, loose, createLevel, goals, isDone, groupAt, canTap, hasMove, giftOf, tap, taps, findRoute,
  };
});
