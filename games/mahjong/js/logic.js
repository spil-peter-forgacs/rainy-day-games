/*
 * Mahjong solitaire rules, layouts, dealing and solver. No DOM access, so it also runs in Node.
 *
 * A layout is a list of places { x, y, z }. x and y count half tiles, so a tile is 2 wide and
 * 2 high; z is the layer. A table is an array with the picture in every place, or GONE.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GONE = -1;
  const PICTURES = 24;

  // Every layer starts with its shift in half tiles, then rows with # for a tile.
  const LAYOUTS = [
    ['Step', [0, 0, '######', '######', '######', '######'], [4, 2, '##', '##']],
    ['Cloud', [0, 0, '..####..', '.######.', '########', '########'], [3, 3, '#####', '#####']],
    ['Tower', [0, 0, '.####.', '######', '######', '######', '######', '.####.'], [2, 2, '####', '####', '####', '####'], [4, 5, '##', '##']],
    ['Boat', [0, 0, '...##...', '..####..', '..####..', '########', '########', '.######.'], [3, 7, '#####', '#####'], [6, 2, '##', '##']],
    ['Umbrella', [0, 0, '..####..', '.######.', '########', '########', '...##...', '...##...', '.####...'], [4, 2, '####', '####', '####'], [6, 3, '##', '##']],
    ['Four corners', [0, 0, '###..###', '###..###', '########', '..####..', '..####..', '########', '###..###', '###..###'], [1, 1, '##..', '##..'], [11, 1, '##', '##'], [1, 11, '##', '##'], [11, 11, '##', '##'], [6, 6, '##', '##']],
    ['House', [0, 0, '...##...', '..####..', '.######.', '########', '.######.', '.######.', '.######.'], [4, 5, '####', '####', '####', '####'], [6, 6, '##', '##', '##']],
    ['Ring', [0, 0, '.######.', '########', '###..###', '##....##', '##....##', '###..###', '########', '.######.'], [2, 1, '######'], [2, 13, '######'], [1, 4, '#', '#', '#', '#'], [13, 4, '#', '#', '#', '#']],
    ['Flower', [0, 0, '..####..', '..####..', '########', '########', '########', '########', '..####..', '..####..'], [5, 1, '###', '###'], [5, 11, '###', '###'], [1, 5, '#######', '#######', '#######'], [4, 6, '####', '####'], [7, 7, '#']],
    ['Bridge', [0, 0, '########', '########', '##....##', '##....##', '##....##', '##....##', '########', '########'], [2, 1, '######', '######'], [2, 11, '######', '######'], [1, 5, '#', '#', '#'], [13, 5, '#', '#', '#'], [4, 2, '####'], [4, 12, '####']],
    ['Duck pond', [0, 0, '.######.', '########', '########', '########', '########', '########', '########', '.######.'], [3, 3, '#####', '#####', '#####', '#####', '#####'], [5, 5, '###', '###', '###']],
    ['Mountain', [0, 0, '########', '########', '########', '########', '########', '########', '########', '########'], [2, 2, '######', '######', '######', '######', '######', '######'], [4, 4, '####', '####', '####', '####'], [6, 6, '##', '##']],
  ];
  // The layers that lie side by side share a height.
  const HEIGHTS = { 'Four corners': [0, 1, 1, 1, 1, 1], Ring: [0, 1, 1, 1, 1], Flower: [0, 1, 1, 1, 2, 3], Bridge: [0, 1, 1, 1, 1, 2, 2], Boat: [0, 1, 1] };

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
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

  const cache = new Map();
  /** The places of a layout, and for each of them what lies on it and beside it. */
  function layoutOf(index) {
    if (cache.has(index)) return cache.get(index);
    const [name, ...layers] = LAYOUTS[index];
    const places = [];
    layers.forEach(([dx, dy, ...rows], k) => {
      const z = (HEIGHTS[name] || [])[k] === undefined ? k : HEIGHTS[name][k];
      rows.forEach((row, r) => [...row].forEach((mark, c) => { if (mark === '#') places.push({ x: dx + 2 * c, y: dy + 2 * r, z }); }));
    });
    const find = (test) => places.map((p) => places.reduce((list, q, j) => (test(p, q) ? list.concat(j) : list), []));
    const layout = {
      name,
      places,
      on: find((p, q) => q.z === p.z + 1 && Math.abs(q.x - p.x) < 2 && Math.abs(q.y - p.y) < 2),
      left: find((p, q) => q.z === p.z && q.x === p.x - 2 && Math.abs(q.y - p.y) < 2),
      right: find((p, q) => q.z === p.z && q.x === p.x + 2 && Math.abs(q.y - p.y) < 2),
    };
    cache.set(index, layout);
    return layout;
  }

  /** A tile can be taken when nothing lies on it and one long side is open. */
  function isFree(layout, table, i) {
    const gone = (j) => table[j] === GONE;
    return table[i] !== GONE && layout.on[i].every(gone) && (layout.left[i].every(gone) || layout.right[i].every(gone));
  }

  const freeTiles = (layout, table) => table.reduce((list, d, i) => (d !== GONE && isFree(layout, table, i) ? list.concat(i) : list), []);

  /** All pairs that can be taken now. */
  function pairs(layout, table) {
    const list = [];
    const free = freeTiles(layout, table);
    free.forEach((a, k) => { for (const b of free.slice(k + 1)) if (table[a] === table[b]) list.push([a, b]); });
    return list;
  }

  function take(table, [a, b]) {
    const next = table.slice();
    next[a] = GONE;
    next[b] = GONE;
    return next;
  }

  /**
   * Lays pictures so that the table can be cleared: takes blank tiles away two by two and
   * gives each two the same picture. `pictures` holds one entry per pair. Null if impossible.
   */
  function deal(layout, table, pictures, random) {
    for (let attempt = 0; attempt < 200; attempt++) {
      let blank = table.slice();
      const next = table.slice();
      const order = shuffle(pictures.slice(), random);
      const route = [];
      while (order.length) {
        const free = shuffle(freeTiles(layout, blank), random);
        if (free.length < 2) break;
        // Taking from the higher layers more often keeps the end from being a single pile.
        free.sort((a, b) => layout.on.length && (layout.places[b].z - layout.places[a].z) * (random() < 0.35 ? 1 : 0));
        const pair = [free[0], free[1]];
        const picture = order.pop();
        next[pair[0]] = picture;
        next[pair[1]] = picture;
        blank = take(blank, pair);
        route.push(pair);
      }
      if (!order.length) return { table: next, route };
    }
    return null;
  }

  /** Same level number, same table, on every device. */
  function createLevel(level) {
    const index = level <= LAYOUTS.length ? level - 1 : 2 + ((level - 3) % (LAYOUTS.length - 2));
    const layout = layoutOf(index);
    const random = rng(level * 8117);
    const count = layout.places.length;
    const kinds = shuffle([...Array(PICTURES).keys()], random);
    const pictures = Array.from({ length: count / 2 }, (_, i) => kinds[Math.floor(i / 2) % PICTURES]);
    return { layout, ...deal(layout, new Array(count).fill(0), pictures, random) };
  }

  /** Lays the tiles that are left anew, so that they can be cleared. Null when no order would do. */
  function reshuffle(layout, table, seed) {
    const left = table.filter((d) => d !== GONE).sort((a, b) => a - b);
    return deal(layout, table, left.filter((_, i) => i % 2), rng(seed));
  }

  /** A way to clear the table as a list of pairs, null when there is none, undefined when it takes too long. */
  function solve(layout, table, limit = 6000) {
    const dead = new Set();
    let looked = 0;
    const search = (now) => {
      const free = freeTiles(layout, now);
      const byPicture = new Map();
      for (const i of free) byPicture.set(now[i], (byPicture.get(now[i]) || []).concat(i));
      if (!now.some((d) => d !== GONE)) return [];
      const key = now.map((d) => (d === GONE ? '.' : '#')).join('');
      if (dead.has(key)) return null;
      if (++looked > limit) return undefined;
      const options = [];
      for (const [picture, list] of byPicture) {
        if (list.length < 2) continue;
        const total = now.filter((d) => d === picture).length;
        if (list.length === total) { // all of them are free, so nothing can go wrong
          let next = now;
          const taken = [];
          for (let k = 0; k < list.length; k += 2) { taken.push([list[k], list[k + 1]]); next = take(next, taken[taken.length - 1]); }
          const rest = search(next);
          if (rest) return taken.concat(rest);
          if (rest === null) dead.add(key);
          return rest;
        }
        for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) options.push([list[a], list[b]]);
      }
      const opens = (i) => layout.places.filter((_, j) => now[j] !== GONE && (layout.on[j].includes(i) || layout.left[j].includes(i) || layout.right[j].includes(i))).length;
      options.sort((p, q) => opens(q[0]) + opens(q[1]) - opens(p[0]) - opens(p[1]));
      for (const pair of options) {
        const rest = search(take(now, pair));
        if (rest === undefined) return undefined;
        if (rest) return [pair].concat(rest);
      }
      dead.add(key);
      return null;
    };
    return search(table);
  }

  return { GONE, PICTURES, LAYOUTS, layoutOf, isFree, pairs, take, createLevel, reshuffle, solve };
});
