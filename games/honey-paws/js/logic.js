/*
 * Rules and levels of Honey Paws, without any drawing.
 *
 * A bear cub walks from cell to cell through a garden of COLS x ROWS and picks flowers and honey. Honey takes time, but
 * not all at once. Bees and wasps fly their rounds, always the same way: { x, y, face } follow from their own clock.
 * Wasps see what is in front of them. One that sees the cub starts, chases it for a while, and goes back to its round.
 * Hedges block the way and the view, and in high grass nobody sees the cub unless they are very near.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [COLS, ROWS] = [9, 12];
  const [LAWN, HEDGE, GRASS] = [0, 1, 2];
  const PACE = 0.25; // seconds for one cell
  const HONEY = 2; // seconds for one pot
  const SIGHT = 3.3; // cells
  const WIDE = 0.62; // half of the angle that a wasp sees, in radians
  const NEAR = 1.15; // so near it notices everything
  const STING = 0.6;
  const LIVES = 3;
  const [START, CHASE, RUSH] = [0.55, 2.6, 3.3]; // seconds, seconds, cells a second
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];

  function rng(seed) {
    let s = seed | 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const at = (x, y) => y * COLS + x;
  function beside(cell, d) { const [x, y] = [(cell % COLS) + DX[d], Math.floor(cell / COLS) + DY[d]]; return x < 0 || y < 0 || x >= COLS || y >= ROWS ? -1 : at(x, y); }

  /* ---------- Rounds ---------- */

  /** A round is a list of legs [seconds, x0, y0, x1, y1, face, hidden]. */
  function legs(points, speed, { stay = 0.7, back = true } = {}) {
    const way = back ? points.concat(points.slice(1, -1).reverse()) : points;
    const list = [];
    way.forEach(([x, y], i) => {
      const [p, q] = way[(i + 1) % way.length];
      const face = Math.atan2(q - y, p - x);
      list.push([Math.hypot(p - x, q - y) / speed, x, y, p, q, face]);
      if (stay) list.push([stay, p, q, p, q, face]);
    });
    return list;
  }
  const roundTime = (guard) => guard.legs.reduce((sum, l) => sum + l[0], 0);
  /** Where a guard is on its round after t seconds. */
  function onRound(guard, t) {
    let left = ((t + guard.shift) % guard.time + guard.time) % guard.time;
    for (const [i, l] of guard.legs.entries()) {
      if (left > l[0] && i < guard.legs.length - 1) { left -= l[0]; continue; }
      const k = l[0] ? Math.min(1, left / l[0]) : 1;
      return { x: l[1] + (l[3] - l[1]) * k, y: l[2] + (l[4] - l[2]) * k, face: l[5], hidden: !!l[6] };
    }
    return null;
  }

  /* ---------- Levels ---------- */

  function shapeOf(level) {
    return {
      flowers: Math.min(9, 3 + Math.floor(level / 5)),
      pots: level < 3 ? 0 : level < 9 ? 1 : level < 22 ? 2 : 3,
      bees: level < 2 ? 1 : level < 5 ? 2 : 1 + (level % 3 === 0 ? 1 : 0),
      wasps: level < 4 ? 0 : Math.min(4, 1 + Math.floor((level - 2) / 7)),
      hedges: Math.min(24, 10 + level),
      grass: level < 5 ? 0 : 4 + (level % 4),
      speed: Math.min(2.3, 1.5 + level * 0.018),
    };
  }

  function makeGarden(level, attempt) {
    const shape = shapeOf(level);
    const random = rng(level * 5407 + attempt * 70001);
    const int = (a, b) => a + Math.floor(random() * (b - a + 1));
    const cells = new Array(COLS * ROWS).fill(LAWN);
    const home = at(int(1, COLS - 2), ROWS - 1);
    const safe = (c) => Math.abs((c % COLS) - (home % COLS)) + Math.abs(Math.floor(c / COLS) - ROWS + 1) < 3;
    for (let n = 0, tries = 0; n < shape.hedges && tries < 200; tries++) { // short walls
      const [x, y, d, long] = [int(0, COLS - 1), int(0, ROWS - 2), int(0, 1), int(2, 4)];
      for (let i = 0; i < long; i++) { const [p, q] = d ? [x + i, y] : [x, y + i]; if (p < COLS && q < ROWS && !safe(at(p, q)) && cells[at(p, q)] === LAWN) { cells[at(p, q)] = HEDGE; n++; } }
    }
    for (let i = 0; i < shape.grass; i++) { const c = int(0, cells.length - 1); for (const p of [c, beside(c, int(0, 3))]) if (p >= 0 && cells[p] === LAWN && p !== home) cells[p] = GRASS; }
    // Everything has to be within reach.
    const far = distances({ cells }, home);
    const open = cells.map((_, c) => c).filter((c) => far[c] < 99);
    if (open.length < 66) return null;
    const things = [];
    const put = (kind, least) => {
      for (let i = 0; i < 60; i++) {
        const c = open[int(0, open.length - 1)];
        if (cells[c] !== LAWN || far[c] < least || things.some((t) => Math.abs((t.cell % COLS) - (c % COLS)) + Math.abs(Math.floor(t.cell / COLS) - Math.floor(c / COLS)) < 3)) continue;
        things.push({ cell: c, kind, look: int(0, 4) });
        return c;
      }
      return -1;
    };
    const pots = [];
    for (let i = 0; i < shape.pots; i++) { const c = put('honey', 6); if (c < 0) return null; pots.push(c); }
    for (let i = 0; i < shape.flowers; i++) if (put('flower', 3) < 0) return null;

    const guards = [];
    const add = (kind, list) => { const g = { kind, legs: list, shift: 0 }; g.time = roundTime(g); g.shift = random() * g.time; guards.push(g); };
    const clear = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && cells[at(x, y)] !== HEDGE && !(Math.abs(x - (home % COLS)) < 3 && y > ROWS - 4);
    /** A straight flight over open cells, as long as wanted. */
    const line = (least) => {
      for (let i = 0; i < 80; i++) {
        const [x, y, d] = [int(0, COLS - 1), int(0, ROWS - 2), int(0, 3)];
        let n = 0;
        while (n < 7 && clear(x + DX[d] * n, y + DY[d] * n)) n++;
        if (n > least) return [[x, y], [x + DX[d] * (n - 1), y + DY[d] * (n - 1)]];
      }
      return null;
    };
    for (let i = 0; i < shape.bees; i++) { const l = line(4); if (!l) return null; add('bee', legs(l, shape.speed * 0.95, { stay: 0.35 })); }
    for (let i = 0; i < shape.wasps; i++) {
      const kind = (level + i) % 4;
      const pot = pots[i % Math.max(1, pots.length)];
      if (kind === 1 && pot !== undefined) { // looks round near a pot
        const spot = [0, 1, 2, 3].filter((d) => { const c = beside(pot, d); return c >= 0 && cells[c] !== HEDGE; }).map((d) => beside(beside(pot, d), d)).find((c) => c >= 0 && cells[c] !== HEDGE);
        if (spot === undefined) return null;
        const [x, y] = [spot % COLS, Math.floor(spot / COLS)];
        const way = random() < 0.5 ? 1 : -1;
        add('wasp', [0, 1, 2, 3].map((k) => [1.5, x, y, x, y, (way * k * Math.PI) / 2]));
      } else if (kind === 2) { // round and round
        let ring = null;
        for (let t = 0; t < 80 && !ring; t++) {
          const [x, y, w, h] = [int(0, COLS - 3), int(0, ROWS - 5), int(2, 4), int(2, 4)];
          const list = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
          let ok = x + w < COLS && y + h < ROWS;
          for (let k = 0; ok && k <= Math.max(w, h); k++) ok = [[x + Math.min(k, w), y], [x + Math.min(k, w), y + h], [x, y + Math.min(k, h)], [x + w, y + Math.min(k, h)]].every(([a, b]) => clear(a, b));
          if (ok) ring = random() < 0.5 ? list : list.reverse();
        }
        if (!ring) return null;
        add('wasp', legs(ring, shape.speed, { stay: 0.45, back: false }));
      } else if (kind === 3) { // comes out of its nest from time to time
        const l = line(3);
        if (!l) return null;
        const [[x, y], [p, q]] = l;
        const out = Math.atan2(q - y, p - x);
        const time = Math.hypot(p - x, q - y) / (shape.speed * 1.15);
        add('nest', [[2.6, x, y, x, y, out, true], [0.8, x, y, x, y, out], [time, x, y, p, q, out], [0.9, p, q, p, q, out], [time, p, q, x, y, out + Math.PI]]);
      } else { const l = line(3); if (!l) return null; add('wasp', legs(l, shape.speed)); }
    }
    return { level, cells, home, things, guards };
  }

  function distances({ cells }, from) {
    const far = new Array(COLS * ROWS).fill(99);
    far[from] = 0;
    const list = [from];
    for (const c of list) for (let d = 0; d < 4; d++) { const to = beside(c, d); if (to >= 0 && far[to] === 99 && cells[to] !== HEDGE) { far[to] = far[c] + 1; list.push(to); } }
    return far;
  }

  // The attempts that gave good gardens, for level 1 to 60; after that 21 to 60 come again.
  const PICKS = '0 1 1 0 3 1 0 2 0 1 1 1 1 1 2 l 1 2 4 6 1 3 2 1s 1f 5 1p 1r 0 o 15 c c 3 12 2u 10 30 3k k 1f 2j c 5 u n u 2u k 6 1b y 4 l e 7 3h f o 3h'.split(' ').map((s) => parseInt(s, 36));
  function createLevel(level) {
    const n = level <= PICKS.length ? level : 21 + ((level - 21) % 40);
    return { ...makeGarden(n, PICKS[n - 1]), level };
  }

  /* ---------- Playing ---------- */

  function newGame(garden) {
    return {
      clock: 0, x: garden.home % COLS, y: ROWS - 1, from: garden.home, to: garden.home, k: 1, face: 2, lives: LIVES, safe: 0,
      things: garden.things.map(() => 0), got: 0, over: false, won: false, seen: 0,
      guards: garden.guards.map((g) => ({ t: 0, mood: 'calm', wait: 0, ...onRound(g, 0) })),
    };
  }

  /** Whether hedges lie between two points. */
  function hidden({ cells }, x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 5);
    for (let i = 1; i < n; i++) { const c = at(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n)); if (cells[c] === HEDGE) return true; }
    return false;
  }
  /** Whether a wasp at g notices the cub at x, y. */
  function sees(garden, g, x, y) {
    if (g.hidden) return false;
    const far = Math.hypot(x - g.x, y - g.y);
    if (far > SIGHT || hidden(garden, g.x, g.y, x, y)) return false;
    if (far < NEAR) return true;
    if (garden.cells[at(Math.round(x), Math.round(y))] === GRASS) return false;
    const off = Math.abs((((Math.atan2(y - g.y, x - g.x) - g.face) % 6.28319) + 9.42478) % 6.28319 - 3.14159);
    return off < WIDE;
  }

  /** `dir` is where the player wants to go, 0 to 3, or -1. */
  function step(garden, s, dir, dt, events) {
    if (s.over) return;
    s.clock += dt;
    s.safe = Math.max(0, s.safe - dt);
    if (s.k < 1) {
      s.k += dt / PACE;
      if (s.k > 0.999) s.k = 1;
      s.x = (s.from % COLS) + ((s.to % COLS) - (s.from % COLS)) * s.k;
      s.y = Math.floor(s.from / COLS) + (Math.floor(s.to / COLS) - Math.floor(s.from / COLS)) * s.k;
      if (s.k === 1) arrive(garden, s, events);
    }
    if (s.k === 1 && dir >= 0 && !s.over) {
      s.face = dir;
      const to = beside(s.to, dir);
      if (to >= 0 && garden.cells[to] !== HEDGE) { s.from = s.to; s.to = to; s.k = 0; }
    }
    if (s.k === 1 && !s.over) { // standing still: honey
      const i = garden.things.findIndex((t, k) => t.cell === s.to && t.kind === 'honey' && s.things[k] < HONEY);
      if (i >= 0) {
        const before = s.things[i];
        s.things[i] = Math.min(HONEY, before + dt);
        if (Math.floor(before * 4) !== Math.floor(s.things[i] * 4)) events.push({ type: 'lick', i });
        if (s.things[i] === HONEY) take(garden, s, i, events);
      }
    }
    if (s.over) return;
    garden.guards.forEach((guard, i) => fly(garden, s, guard, s.guards[i], i, dt, events));
  }
  function arrive(garden, s, events) {
    const i = garden.things.findIndex((t, k) => t.cell === s.to && t.kind === 'flower' && !s.things[k]);
    if (i >= 0) { s.things[i] = 1; take(garden, s, i, events); }
    if (s.got === garden.things.length && s.to === garden.home) { s.over = s.won = true; events.push({ type: 'won' }); }
  }
  function take(garden, s, i, events) {
    s.got++;
    events.push({ type: 'take', i, all: s.got === garden.things.length });
  }

  function fly(garden, s, guard, g, i, dt, events) {
    const away = () => Math.hypot(s.x - g.x, s.y - g.y);
    const look = guard.kind !== 'bee' && !s.safe && sees(garden, g, s.x, s.y);
    const go = (x, y, speed) => { const far = Math.hypot(x - g.x, y - g.y); const d = Math.min(far, speed * dt); if (far > 0.001) { g.x += ((x - g.x) / far) * d; g.y += ((y - g.y) / far) * d; g.face = Math.atan2(y - g.y, x - g.x) || g.face; } return far - d < 0.01; };
    if (g.mood === 'calm') {
      g.t += dt;
      Object.assign(g, onRound(guard, g.t));
      if (look) { g.mood = 'start'; g.wait = START; g.face = Math.atan2(s.y - g.y, s.x - g.x); s.seen++; events.push({ type: 'seen', i }); }
    } else if (g.mood === 'start') {
      g.wait -= dt;
      if (look) g.face = Math.atan2(s.y - g.y, s.x - g.x);
      if (g.wait <= 0) { g.mood = 'chase'; g.wait = CHASE; }
    } else if (g.mood === 'chase') {
      go(s.x, s.y, RUSH);
      g.wait -= look ? dt * 0.45 : dt * 1.6;
      if (g.wait <= 0 || s.safe) g.mood = 'back';
    } else {
      const home = onRound(guard, g.t);
      if (go(home.x, home.y, 2.4)) { g.mood = 'calm'; g.face = home.face; } else if (look && away() < NEAR) { g.mood = 'chase'; g.wait = 1; }
    }
    if (!s.safe && !g.hidden && away() < STING) {
      s.lives--;
      s.safe = 2.2;
      events.push({ type: 'sting', i });
      Object.assign(s, { from: garden.home, to: garden.home, k: 1, x: garden.home % COLS, y: ROWS - 1, face: 2 });
      if (g.mood !== 'calm') g.mood = 'back';
      if (!s.lives) { s.over = true; events.push({ type: 'lost' }); }
    }
  }

  /** Directions of the shortest way to a cell, or null. */
  function wayTo(garden, from, to) {
    if (garden.cells[to] === HEDGE) return null;
    const far = distances(garden, to);
    if (far[from] === 99) return null;
    const list = [];
    for (let c = from; c !== to;) { const d = [0, 1, 2, 3].find((k) => { const n = beside(c, k); return n >= 0 && far[n] === far[c] - 1; }); list.push(d); c = beside(c, d); }
    return list;
  }

  /**
   * Looks for a way to fetch everything unseen: one that knows all rounds by heart. Steps of PACE seconds; gives the
   * directions (-1 to wait), or null.
   */
  function plan(garden, most = 420) {
    const licks = Math.ceil(HONEY / PACE) + 1;
    const cache = [];
    const danger = (cell, k) => {
      if (!cache[k]) {
        cache[k] = new Uint8Array(COLS * ROWS);
        for (let q = 0; q < 3; q++) for (const guard of garden.guards) {
          const g = onRound(guard, (k + q / 3) * PACE);
          for (let c = 0; c < cache[k].length; c++) {
            const [x, y] = [c % COLS, Math.floor(c / COLS)];
            if (cache[k][c] || g.hidden) continue;
            if (Math.hypot(x - g.x, y - g.y) < 1.2 || (guard.kind !== 'bee' && sees(garden, g, x, y))) cache[k][c] = 1;
          }
        }
      }
      return cache[k][cell];
    };
    /** Whether one can stay unseen for some more time from here. */
    const lasts = (c, n) => { let now = new Set([c]); for (let i = 1; i < 14 && now.size; i++) { const next = new Set(); for (const p of now) for (let d = -1; d < 4; d++) { const to = d < 0 ? p : beside(p, d); if (to >= 0 && garden.cells[to] !== HEDGE && !danger(to, n + i) && !danger(to, n + i - 1) && !danger(p, n + i - 1)) next.add(to); } now = next; } return now.size > 0; };
    const todo = garden.things.map((_, i) => i);
    const out = [];
    let cell = garden.home;
    let k = 0;
    while (todo.length || cell !== garden.home) {
      const wide = licks + 1;
      let layer = [[cell, 0, 0]]; // cell, thing being licked + 1, licks
      const key = (c, i, l) => (c * 16 + i) * wide + l;
      const from = [new Map([[key(cell, 0, 0), null]])];
      let end = null;
      for (let n = 1; k + n < most && !end && layer.length; n++) {
        const next = new Map();
        for (const [c, i, l] of layer) for (let d = -1; d < 4 && !end; d++) {
          const to = d < 0 ? c : beside(c, d);
          if (to < 0 || garden.cells[to] === HEDGE || danger(to, k + n) || danger(to, k + n - 1) || danger(c, k + n - 1)) continue;
          const thing = todo.find((t) => garden.things[t].cell === to);
          let [a, b] = [i, l];
          if (d < 0 && thing !== undefined && garden.things[thing].kind === 'honey') { if (a !== thing + 1) [a, b] = [thing + 1, 0]; b++; }
          const id = key(to, a, b);
          if (next.has(id)) continue;
          next.set(id, [to, a, b, key(c, i, l), d]);
          const done = todo.length ? thing !== undefined && (garden.things[thing].kind === 'flower' || b >= licks) : to === garden.home;
          if (done && lasts(to, k + n)) end = { id, n, thing, to };
        }
        layer = [...next.values()];
        from.push(next);
      }
      if (!end) return null;
      const way = [];
      for (let n = end.n, id = end.id; n > 0; n--) { const e = from[n].get(id); way.push(e[4]); id = e[3]; }
      out.push(...way.reverse());
      k += end.n;
      cell = end.to;
      if (end.thing !== undefined) todo.splice(todo.indexOf(end.thing), 1);
    }
    return out;
  }

  return { COLS, ROWS, LAWN, HEDGE, GRASS, PACE, HONEY, SIGHT, WIDE, LIVES, DX, DY, beside, shapeOf, makeGarden, createLevel, newGame, onRound, sees, step, wayTo, distances, plan };
});
