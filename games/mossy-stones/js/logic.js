/*
 * Mossy Stones rules, level generator and solver. No DOM access, so it also runs in Node.
 *
 * The garden is a flat array, row by row. A stone is a number: colour * 6 + symbol. A level
 * has a fixed order of stones, and `placed` counts how many of them are in the garden.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KINDS = 6; // colours, and also symbols
  const NONE = -1;
  const POINTS = [0, 1, 2, 4, 8]; // by the number of neighbours a stone is laid against

  const colorOf = (stone) => Math.floor(stone / KINDS);
  const symbolOf = (stone) => stone % KINDS;

  const cache = new Map();
  /** For every cell the cells beside, above and below it. */
  function neighboursOf(cols, rows) {
    const key = cols * 100 + rows;
    if (!cache.has(key)) {
      cache.set(key, Array.from({ length: cols * rows }, (_, at) => {
        const x = at % cols;
        const list = [];
        if (at >= cols) list.push(at - cols);
        if (x < cols - 1) list.push(at + 1);
        if (at < cols * (rows - 1)) list.push(at + cols);
        if (x > 0) list.push(at - 1);
        return list;
      }));
    }
    return cache.get(key);
  }

  /**
   * How many neighbours a stone would match in this cell, or 0 if it may not go there.
   * Every neighbour must share its colour or its symbol, and the two kinds of match have to
   * be shared out evenly: one and one, two and one, or two and two.
   */
  function matches(cells, around, at, stone) {
    if (cells[at] !== NONE) return 0;
    let count = 0;
    let byColor = 0;
    let bySymbol = 0;
    for (const next of around[at]) {
      const other = cells[next];
      if (other === NONE) continue;
      count++;
      const color = colorOf(other) === colorOf(stone);
      const symbol = symbolOf(other) === symbolOf(stone);
      if (!color && !symbol) return 0;
      if (color && !symbol) byColor++;
      if (symbol && !color) bySymbol++;
    }
    return Math.max(byColor, bySymbol) <= Math.ceil(count / 2) ? count : 0;
  }

  /** All cells where a stone may go, as [cell, neighbours]. */
  function places(level, cells, stone) {
    const around = neighboursOf(level.cols, level.rows);
    const list = [];
    for (let at = 0; at < cells.length; at++) {
      const count = matches(cells, around, at, stone);
      if (count) list.push([at, count]);
    }
    return list;
  }

  function lay(cells, at, stone) {
    const next = cells.slice();
    next[at] = stone;
    return next;
  }

  /* ---------- Levels ---------- */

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

  // [first level, colours, symbols, columns, rows]. There are two of every stone.
  const CURVE = [
    [1, 3, 3, 5, 5], [3, 4, 3, 5, 6], [5, 4, 4, 6, 7], [9, 5, 4, 6, 9], [13, 5, 5, 7, 10], [19, 6, 5, 7, 11],
    [26, 6, 6, 8, 12], [45, 6, 6, 8, 11],
  ];

  function shapeOf(level) {
    let shape = CURVE[0];
    for (const row of CURVE) if (level >= row[0]) shape = row;
    return { colors: shape[1], symbols: shape[2], cols: shape[3], rows: shape[4] };
  }

  /**
   * Fills a garden by always taking a stone from the pouch that still fits somewhere. The
   * order in which that happens becomes the order of the level, so it can be finished.
   */
  function grow(shape, random) {
    const { colors, symbols, cols, rows } = shape;
    const around = neighboursOf(cols, rows);
    const colorSet = shuffle([...Array(KINDS).keys()], random).slice(0, colors);
    const symbolSet = shuffle([...Array(KINDS).keys()], random).slice(0, symbols);
    const pouch = [];
    for (const c of colorSet) for (const s of symbolSet) pouch.push(c * KINDS + s, c * KINDS + s);
    const cells = new Array(cols * rows).fill(NONE);

    // The first stones show every colour and symbol once, and lie apart.
    const starters = Math.max(colors, symbols);
    for (let i = 0; i < starters; i++) {
      const stone = colorSet[i % colors] * KINDS + symbolSet[i % symbols];
      const free = cells.map((_, at) => at).filter((at) => cells[at] === NONE
        && around[at].every((n) => cells[n] === NONE && around[n].every((m) => cells[m] === NONE)));
      const spot = free.length ? free : cells.map((_, at) => at).filter((at) => cells[at] === NONE && around[at].every((n) => cells[n] === NONE));
      if (!spot.length) return null;
      cells[spot[Math.floor(random() * spot.length)]] = stone;
      pouch.splice(pouch.indexOf(stone), 1);
    }
    const start = cells.slice();

    const order = [];
    const route = [];
    let points = 0;
    while (pouch.length) {
      const options = [];
      for (const stone of new Set(pouch)) {
        for (const [at, count] of places(shape, cells, stone)) {
          // Likes good matches, and stones that are hard to place later get their turn early.
          options.push({ stone, at, count, value: count * 1.3 + random() * 3.2 });
        }
      }
      if (!options.length) return null;
      const choice = options.reduce((best, o) => (o.value > best.value ? o : best));
      cells[choice.at] = choice.stone;
      pouch.splice(pouch.indexOf(choice.stone), 1);
      order.push(choice.stone);
      route.push(choice.at);
      points += POINTS[choice.count];
    }
    return { start, order, route, points };
  }

  /** Same level number, same garden and same order of stones, on every device. */
  function createLevel(level) {
    const shape = shapeOf(level);
    let best = null;
    for (let attempt = 0, made = 0; made < 3 && !(made && attempt > 5); attempt++) {
      const garden = grow(shape, rng(level * 7919 + attempt * 104729));
      if (!garden) continue;
      made++;
      if (!best || garden.points > best.points) best = garden;
    }
    return { ...shape, ...best };
  }

  /* ---------- Solver ---------- */

  /**
   * Looks for a way to lay all remaining stones for many points (beam search). Call run(ms)
   * until it returns true. `route` is then a list of cells, or null if nothing was found.
   */
  function findRoute(level, cells, placed, width = 16) {
    const { order } = level;
    const around = neighboursOf(level.cols, level.rows);
    let beam = [{ cells, points: 0, parent: null, at: -1 }];
    let next = new Map();
    let index = 0;
    let turn = placed;
    const search = { done: turn >= order.length, route: turn >= order.length ? [] : null, points: 0, run };

    // Room for the stones still to come: those without a place count heavily against a garden.
    function room(board) {
      let value = 0;
      const known = new Map();
      for (let i = turn + 1; i < order.length; i++) {
        const stone = order[i];
        if (!known.has(stone)) {
          let spots = 0;
          for (let at = 0; at < board.length && spots < 4; at++) if (matches(board, around, at, stone)) spots++;
          known.set(stone, spots);
        }
        const spots = known.get(stone);
        const soon = i - turn < 6 ? 2 : 1;
        value += spots ? Math.min(spots, 4) * 0.3 * soon : -5 * soon;
      }
      return value;
    }

    function run(ms = Infinity) {
      const end = Date.now() + ms;
      while (!search.done) {
        if (index === beam.length) {
          turn++;
          beam = [...next.values()].sort((a, b) => b.value - a.value).slice(0, width);
          next = new Map();
          index = 0;
          if (turn === order.length && beam.length) {
            const top = beam.reduce((a, b) => (b.points > a.points ? b : a));
            search.route = [];
            for (let n = top; n.parent; n = n.parent) search.route.unshift(n.at);
            search.points = top.points;
          }
          if (!beam.length || turn === order.length) { search.done = true; break; }
        }
        const node = beam[index++];
        for (const [at, count] of places(level, node.cells, order[turn])) {
          const board = lay(node.cells, at, order[turn]);
          const key = board.join();
          const points = node.points + POINTS[count];
          if (next.has(key) && next.get(key).points >= points) continue;
          next.set(key, { cells: board, points, parent: node, at, value: points + room(board) });
        }
        if (Date.now() >= end) break;
      }
      return search.done;
    }
    return search;
  }

  return { KINDS, NONE, POINTS, colorOf, symbolOf, neighboursOf, matches, places, lay, shapeOf, createLevel, findRoute };
});
