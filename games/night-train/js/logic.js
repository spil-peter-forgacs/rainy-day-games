/*
 * Rules and levels of Night Train, without any drawing.
 *
 * The line starts in a tunnel and splits at points until every branch ends in a town. Cells of
 * the COLS x ROWS land are numbered row by row. `track[cell]` is { from, to } with directions
 * 0 up, 1 right, 2 down, 3 left: where trains come from, and one or two ways on (none in a town).
 * `points` in the state says for every split which of the two ways is set.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 7;
  const ROWS = 9;
  const STEP = 1 / 60;
  const LIVES = 3; // so many trains may go wrong, the last one closes the line
  const LENGTH = 1.6; // cells from the front of a train to its end
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const TAP = 0.5; // seconds the robot player needs for every tap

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

  function beside(cell, dir) {
    const x = (cell % COLS) + DX[dir];
    const y = Math.floor(cell / COLS) + DY[dir];
    return x < 0 || y < 0 || x >= COLS || y >= ROWS ? -1 : y * COLS + x;
  }

  /* ---------- Levels ---------- */

  function shapeOf(level) {
    const hard = Math.min(1, level / 60);
    const breather = level > 5 && level % 5 === 1;
    return {
      towns: Math.min(8, level === 1 ? 2 : level < 5 ? 3 : level < 12 ? 4 : level < 22 ? 5 : level < 36 ? 6 : level < 55 ? 7 : 8) - (breather ? 1 : 0),
      trains: Math.round(Math.min(7 + level * 0.45, 30)),
      speed: 1.05 + 0.75 * hard,
      wait: 3.9 - 1.8 * hard + (breather ? 0.3 : 0), // seconds between trains
    };
  }

  /** Lays one random line with this many towns, or returns null when it gets stuck. */
  function layTrack(towns, random) {
    const track = new Array(COLS * ROWS).fill(null);
    const start = 1 + Math.floor(random() * (COLS - 2));
    const room = (cell) => cell >= 0 && !track[cell];
    /** Builds on from a free cell. Returns false when there is no room. */
    const grow = (cell, from, count, depth) => {
      const steps = (depth ? 1 : 0) + Math.floor(random() * 3) + (count === 1 ? 1 : 0);
      for (let i = 0; ; i++) {
        track[cell] = { from, to: [] };
        const ways = shuffle([0, 1, 2, 3].filter((d) => d !== from && room(beside(cell, d))), random);
        if (i >= steps) {
          if (count === 1) return true;
          if (ways.length >= 2) {
            const [a, b] = ways;
            const left = Math.max(1, Math.min(count - 1, Math.round(count * (0.3 + random() * 0.4))));
            track[cell].to = [a, b].sort((p, q) => p - q);
            // Both first cells are taken before either branch grows, so they can't steal them.
            const [ca, cb] = [beside(cell, a), beside(cell, b)];
            track[cb] = { from: (b + 2) % 4, to: [] };
            if (!grow(ca, (a + 2) % 4, left, depth + 1)) return false;
            track[cb] = null;
            return grow(cb, (b + 2) % 4, count - left, depth + 1);
          }
          if (i > steps + 5) return false;
        }
        if (!ways.length) return count === 1 && i > 0;
        const straight = (from + 2) % 4;
        const next = ways.includes(straight) && random() < 0.6 ? straight : ways[0];
        track[cell].to = [next];
        from = (next + 2) % 4;
        cell = beside(cell, next);
      }
    };
    return grow(start, 0, towns, 0) ? { start, track } : null;
  }

  const isTown = (piece) => piece && !piece.to.length;
  const isSplit = (piece) => piece && piece.to.length === 2;

  /** Same level number, same line and same trains, on every device. */
  function createLevel(number) {
    const { towns: count, trains, speed, wait } = shapeOf(number);
    const random = rng(number * 7331);
    let best = null;
    for (let attempt = 0, tried = 0; attempt < 4000 && tried < 60; attempt++) {
      const land = layTrack(count, random);
      if (!land) continue;
      tried++;
      // A good line fills the land and gives time between points.
      const cells = land.track.map((p, c) => (p ? c : -1)).filter((c) => c >= 0);
      const xs = cells.map((c) => c % COLS);
      const ys = cells.map((c) => Math.floor(c / COLS));
      const tight = cells.filter((c) => isSplit(land.track[c]) && land.track[c].to.some((d) => isSplit(land.track[beside(c, d)]))).length;
      const near = cells.filter((c) => isTown(land.track[c]) && isSplit(land.track[beside(c, land.track[c].from)])).length;
      const score = (Math.max(...xs) - Math.min(...xs)) * 1.5 + Math.max(...ys) - Math.min(...ys) + cells.length * 0.25 - tight * 5 - near * 2;
      if (!best || score > best.score) best = { ...land, score };
    }
    const { start, track } = best;
    const homes = track.map((p, c) => (isTown(p) ? c : -1)).filter((c) => c >= 0);
    const colors = shuffle([0, 1, 2, 4, 6, 3, 7, 5].slice(0, homes.length), random); // the ones that look alike come last
    const town = new Map(homes.map((c, i) => [c, colors[i]]));
    // Every colour comes by, and rarely three times in a row.
    const order = shuffle(colors.slice(), random);
    while (order.length < trains) {
      const c = colors[Math.floor(random() * colors.length)];
      if (c === order[order.length - 1] && random() < 0.7) continue;
      order.push(c);
    }
    const level = { number, start, track, town, order, speed, wait };
    level.splits = track.map((p, c) => (isSplit(p) ? c : -1)).filter((c) => c >= 0);
    level.ways = new Map(homes.map((c) => [town.get(c), wayTo(level, c)]));
    level.fresh = { clock: 0, sent: 0, trains: [], points: Object.fromEntries(level.splits.map((c) => [c, 0])), home: 0, wrong: 0, over: false };
    // Never faster than a player who needs TAP seconds for every tap can handle.
    while (robot(level).wrong) level.wait *= 1.08;
    return level;
  }

  /** Which way every split on the road to this town must point. */
  function wayTo({ track }, cell) {
    const need = new Map();
    while (track[cell]) {
      const { from } = track[cell];
      const before = beside(cell, from);
      if (before < 0 || !track[before]) break;
      if (isSplit(track[before])) need.set(before, track[before].to.indexOf((from + 2) % 4));
      cell = before;
    }
    return need;
  }

  /* ---------- Playing ---------- */

  const copy = (s) => ({ ...s, points: { ...s.points }, trains: s.trains.map((t) => ({ ...t, route: t.route.slice() })) });

  /** Moves everything on by one STEP. A train is { c, d, route }: the front is d cells along its route. */
  function step(level, state, events) {
    if (state.over) return;
    const { track, town, order, speed, wait } = level;
    state.clock += STEP;
    if (state.sent < order.length && state.clock >= 1 + state.sent * wait) {
      state.trains.push({ c: order[state.sent], d: 0, route: [[level.start, 0, exit(level, state, level.start)]], done: false });
      state.sent++;
      events.push({ type: 'leave' });
    }
    for (const train of state.trains) {
      train.d += speed * STEP;
      const [cell, , out] = train.route[train.route.length - 1];
      if (isTown(track[cell])) {
        if (!train.done && train.d >= train.route.length - 0.5) {
          train.done = true;
          const right = town.get(cell) === train.c;
          if (right) state.home++; else state.wrong++;
          events.push({ type: right ? 'home' : 'wrong', cell, c: train.c });
          if (state.wrong >= LIVES) { state.over = true; events.push({ type: 'closed' }); return; }
        }
      } else if (train.d >= train.route.length) {
        const next = beside(cell, out);
        train.route.push([next, (out + 2) % 4, exit(level, state, next)]);
      }
    }
    state.trains = state.trains.filter((t) => t.d < t.route.length + LENGTH);
    if (state.sent === order.length && !state.trains.length) { state.over = true; events.push({ type: 'all' }); }
  }

  /** The way out of a cell as the points are now; -1 in a town. */
  function exit({ track }, state, cell) {
    const { to } = track[cell];
    return to.length === 2 ? to[state.points[cell]] : to.length ? to[0] : -1;
  }

  /** Points can't move while a train is on them. */
  const isBusy = (state, cell) => state.trains.some((t) => t.route.some(([c], i) => c === cell && t.d >= i && t.d - LENGTH < i + 1));

  function flip(state, cell) {
    if (isBusy(state, cell)) return false;
    state.points[cell] = 1 - state.points[cell];
    return true;
  }

  /** The next points that need a tap: { cell, eta } sorted by time, for trains on the line and about to leave. */
  function wrongPoints(level, state) {
    const { track, ways, start, order, wait, speed } = level;
    const claims = new Map(); // points -> the first train that will come by
    const visit = (color, cell, eta) => {
      const need = ways.get(color);
      for (let c = cell; c >= 0 && track[c] && track[c].to.length; eta++) {
        let out = track[c].to[0];
        if (isSplit(track[c])) {
          if (!need.has(c)) return; // on the wrong line already
          if (!claims.has(c)) claims.set(c, { want: need.get(c), eta: eta / speed });
          out = track[c].to[need.get(c)];
        }
        c = beside(c, out);
      }
    };
    for (const t of state.trains) { // the first train is ahead of the others everywhere
      const [cell, , out] = t.route[t.route.length - 1];
      if (out >= 0) visit(t.c, beside(cell, out), t.route.length - t.d);
    }
    if (state.sent < order.length) visit(order[state.sent], start, (1 + state.sent * wait - state.clock) * speed);
    return [...claims].filter(([c, { want }]) => state.points[c] !== want).map(([cell, { eta }]) => ({ cell, eta })).sort((a, b) => a.eta - b.eta);
  }

  /** Plays the level with one tap every TAP seconds. Returns the end state. */
  function robot(level) {
    const state = copy(level.fresh);
    let rest = 0;
    while (!state.over) {
      step(level, state, []);
      rest -= STEP;
      if (rest > 0) continue;
      const next = wrongPoints(level, state).find(({ cell }) => !isBusy(state, cell));
      if (next) { flip(state, next.cell); rest = TAP; }
    }
    return state;
  }

  return { COLS, ROWS, STEP, LIVES, LENGTH, DX, DY, beside, isTown, isSplit, shapeOf, createLevel, copy, step, exit, isBusy, flip, wrongPoints, robot };
});
