/*
 * Rules and levels of Whistle Stop, without any drawing.
 *
 * Every train goes round its own loop, a rectangle on a land of COLS x ROWS cells (numbered row by row). Loops cross
 * each other. A tap stops a train or sends it off. When it stands at a platform, animals and goods get on and off by
 * themselves, also to change trains; at the shed one can add wagons or leave them. Two trains on one crossing crash.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [COLS, ROWS] = [7, 9];
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const LIVES = 3;
  const SEATS = 3; // in every wagon
  const HEAD = 0.82; // length of the engine and of a wagon, in cells
  const CAR = 0.78;
  const MOST = 4; // wagons behind one engine
  const SPEED = 1.35;
  const BOARD = 0.32; // seconds for one to get on or off
  const WRECK = 2.6; // seconds after a crash

  function rng(seed) {
    let s = seed | 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(list, random) { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; }

  /* ---------- Land ---------- */

  /** The cells of a rectangle clockwise from the top left corner: { cell, a, b } with the sides where a train comes in and goes out. */
  function loopOf([x0, y0, x1, y1]) {
    const list = [];
    const put = (x, y, a, b) => list.push({ cell: y * COLS + x, a, b });
    put(x0, y0, 2, 1);
    for (let x = x0 + 1; x < x1; x++) put(x, y0, 3, 1);
    put(x1, y0, 3, 2);
    for (let y = y0 + 1; y < y1; y++) put(x1, y, 0, 2);
    put(x1, y1, 0, 3);
    for (let x = x1 - 1; x > x0; x--) put(x, y1, 1, 3);
    put(x0, y1, 1, 0);
    for (let y = y1 - 1; y > y0; y--) put(x0, y, 2, 0);
    return list;
  }
  const straight = (p) => (p.a + p.b) % 2 === 0;

  function shapeOf(level) {
    return {
      loops: level < 2 ? 1 : level < 9 ? 2 : 3,
      stations: Math.min(7, level < 2 ? 2 : level < 5 ? 3 : 4 + Math.floor(level / 12)),
      items: Math.round(Math.min(26, 3 + level * 0.75)),
      change: level >= 4, // some have to change trains
      goods: level >= 6,
      shed: level >= 8,
    };
  }

  function makeLand(level, attempt) {
    const shape = shapeOf(level);
    const random = rng(level * 8317 + attempt * 60013);
    const int = (a, b) => a + Math.floor(random() * (b - a + 1));
    const loops = [];
    const used = new Map(); // cell -> list of { loop, piece }
    for (let tries = 0; loops.length < shape.loops; tries++) {
      if (tries > 120) return null;
      const w = int(2, 5);
      const h = int(2, 6);
      if (w + h < (shape.loops < 3 ? 6 : 5) || (shape.loops === 1 && w + h < 8)) continue;
      const x0 = int(0, COLS - 1 - w);
      const y0 = int(0, ROWS - 1 - h);
      const loop = loopOf([x0, y0, x0 + w, y0 + h]);
      let meets = 0;
      const fits = loop.every((p) => {
        const there = used.get(p.cell);
        if (!there) return true;
        meets++;
        return there.length === 1 && straight(p) && straight(there[0].piece) && p.a % 2 !== there[0].piece.a % 2;
      });
      if (!fits || (loops.length && !meets)) continue;
      loop.forEach((piece) => used.set(piece.cell, (used.get(piece.cell) || []).concat({ loop: loops.length, piece })));
      loops.push(loop);
    }
    const crossings = [...used].filter(([, list]) => list.length === 2).map(([cell]) => cell);
    // Too many crossings on one loop leave no place to wait.
    if (loops.some((loop) => loop.filter((p) => crossings.includes(p.cell)).length > 4)) return null;

    /** Loops that pass beside a cell, with the place where a train stops: [{ loop, stop }]. */
    const passing = (cell) => {
      const [x, y] = [cell % COLS, Math.floor(cell / COLS)];
      const list = [];
      for (let d = 0; d < 4; d++) {
        const [p, q] = [x + DX[d], y + DY[d]];
        if (p < 0 || q < 0 || p >= COLS || q >= ROWS) continue;
        const there = used.get(q * COLS + p);
        if (!there || there.length > 1 || !straight(there[0].piece) || there[0].piece.a % 2 === d % 2) continue;
        const { loop, piece } = there[0];
        if (!list.some((e) => e.loop === loop)) list.push({ loop, stop: loops[loop].indexOf(piece), side: d });
      }
      return list;
    };
    const free = shuffle(Array.from({ length: COLS * ROWS }, (_, c) => c).filter((c) => !used.has(c)).map((cell) => ({ cell, by: passing(cell) })).filter((e) => e.by.length), random);
    const chosen = [];
    const far = (cell) => chosen.every((e) => Math.abs(e.cell % COLS - (cell % COLS)) + Math.abs(Math.floor(e.cell / COLS) - Math.floor(cell / COLS)) > 1);
    const take = (test) => { const e = free.find((f) => !chosen.includes(f) && far(f.cell) && test(f)); if (e) chosen.push(e); return !!e; };
    // Platforms between two loops first, until all loops hang together.
    const groups = loops.map((_, i) => i);
    const joined = () => new Set(groups).size === 1;
    while (!joined()) {
      if (!take((e) => e.by.length > 1 && new Set(e.by.map((b) => groups[b.loop])).size > 1)) return null;
      const now = chosen[chosen.length - 1].by.map((b) => groups[b.loop]);
      groups.forEach((g, i) => { if (now.includes(g)) groups[i] = now[0]; });
    }
    for (let i = 0; i < loops.length; i++) while (chosen.filter((e) => e.by.some((b) => b.loop === i)).length < 2) if (!take((e) => e.by.some((b) => b.loop === i))) return null;
    if (chosen.length > Math.max(shape.stations, loops.length + 1)) return null;
    while (chosen.length < shape.stations) if (!take(() => true)) return null;
    const stations = chosen.slice();
    let shed = null;
    if (shape.shed) { if (!take((e) => e.by.length === 1) && !take(() => true)) return null; shed = chosen.pop(); }

    const land = { level, loops, crossings, stations, shed };
    land.away = distances(land);
    // Every loop needs a platform where a train stands clear of the crossings.
    const items = [];
    const need = shape.items;
    for (let i = 0; items.length < need && i < 400; i++) {
      const [from, to] = [int(0, stations.length - 1), int(0, stations.length - 1)];
      if (from === to) continue;
      const best = Math.min(...stations[from].by.map((b) => land.away[b.loop][to]));
      if (best > (shape.change ? (level < 14 ? 1 : 2) : 0) || (best && random() < 0.4)) continue;
      const kind = shape.goods && random() < 0.4 ? 'g' : 'p';
      items.push({ id: items.length, from, to, kind, look: int(0, 5) });
    }
    if (items.length < need) return null;
    if (shape.change && !items.some((e) => Math.min(...stations[e.from].by.map((b) => land.away[b.loop][e.to])) > 0)) return null;
    if (shape.goods && !items.some((e) => e.kind === 'g')) return null;
    land.items = items;
    // Trains stand far from crossings; one that can reach the shed fetches its goods wagon there.
    land.trains = [];
    for (let i = 0; i < loops.length; i++) {
      const atShed = shed && shed.by.some((b) => b.loop === i);
      const cars = shape.goods && !atShed ? ['p', 'g'] : ['p'];
      const spots = loops[i].map((_, d) => d).filter((d) => clear(land, i, d + 0.5, cars.length) && !stations.some((e) => e.by.some((b) => b.loop === i && b.stop === d)));
      if (!spots.length) return null;
      land.trains.push({ loop: i, d: spots[int(0, spots.length - 1)] + 0.5, cars });
    }
    land.stock = shed ? ['g', 'p', 'g', 'p'].slice(0, level < 14 ? 2 : 3) : [];
    return land;
  }

  /** How often one has to change trains from each loop to reach each platform. */
  function distances({ loops, stations }) {
    return loops.map((_, start) => {
      const far = new Array(stations.length).fill(99);
      const seen = new Map([[start, 0]]);
      for (const [loop, n] of seen) stations.forEach((e, i) => {
        if (!e.by.some((b) => b.loop === loop)) return;
        far[i] = Math.min(far[i], n);
        for (const b of e.by) if (!seen.has(b.loop)) seen.set(b.loop, n + 1);
      });
      return far;
    });
  }

  const long = (train) => HEAD + train.cars.length * CAR;
  const mod = (v, n) => ((v % n) + n) % n;
  /** Whether a train whose front is at d touches place i of its loop; `more` makes the place larger. */
  function covers(loop, d, length, i, more = 0) {
    const n = loop.length;
    // From the front backwards: the place lies between `near` and `near + 1`.
    const near = mod(d - (i + 1) - more, n);
    return near < length || near > n - 1 - 2 * more;
  }
  function clear(land, l, d, cars) {
    const loop = land.loops[l];
    return !loop.some((p, i) => land.crossings.includes(p.cell) && covers(loop, d, HEAD + cars * CAR, i, 0.1));
  }

  // The attempts that gave good levels, for level 1 to 60; after that 21 to 60 come again.
  const PICKS = '6 7 9 k d m c d i n 13 1e n 1q a 6 19 0 6 18 1f a 1v 1b 1 1l 3m 19 2p 1z 7 2 g 3q 8 4q 2t 6 54 3d 11 1d 3e 1l 5s 2k 1u 4o 33 40 12 5a 41 35 35 3b 5v 3v ct 6i'.split(' ').map((s) => parseInt(s, 36));
  function createLevel(level) {
    const n = level <= PICKS.length ? level : 21 + ((level - 21) % 40);
    return { ...makeLand(n, PICKS[n - 1]), level };
  }

  /* ---------- Playing ---------- */

  function newGame(land) {
    return {
      clock: 0, crashes: 0, home: 0, over: false, won: false,
      trains: land.trains.map((t) => ({ loop: t.loop, d: t.d, cars: t.cars.map((kind) => ({ kind, load: [] })), go: false, v: 0, busy: 0, wreck: 0 })),
      waiting: land.stations.map((_, i) => land.items.filter((e) => e.from === i).map((e) => e.id)),
      stock: land.stock.slice(), ghosts: [],
    };
  }

  /** The platform where a standing train is, as an index; -1 on the line. The shed is stations.length. */
  function platformOf(land, t) {
    const loop = land.loops[t.loop];
    const all = land.shed ? land.stations.concat(land.shed) : land.stations;
    let best = -1;
    let near = 99;
    all.forEach((e, i) => {
      const by = e.by.find((b) => b.loop === t.loop);
      if (!by || !covers(loop, t.d, long(t), by.stop)) return;
      const off = Math.abs(mod(t.d - by.stop - 0.9 + loop.length / 2, loop.length) - loop.length / 2);
      if (off < near) { near = off; best = i; }
    });
    return best;
  }

  /** What one item does when a train stands at a platform: 'on', 'off' or ''. */
  function wants(land, loop, station, item, aboard) {
    const { to } = land.items[item];
    const here = land.away[loop][to];
    const best = Math.min(...land.stations[station].by.map((b) => land.away[b.loop][to]));
    if (aboard) return station === to || best < here ? 'off' : '';
    return here === best ? 'on' : '';
  }

  function toggle(state, i) {
    const t = state.trains[i];
    if (state.over || t.wreck > 0) return false;
    t.go = !t.go;
    return true;
  }

  function step(land, state, dt, events) {
    if (state.over) return;
    state.clock += dt;
    state.trains.forEach((t, i) => {
      if (t.wreck > 0) { t.wreck -= dt; if (t.wreck <= 0) { t.wreck = 0; t.go = true; } return; }
      t.v = t.go ? Math.min(SPEED, t.v + dt * 4) : Math.max(0, t.v - dt * 6);
      t.d = mod(t.d + t.v * dt, land.loops[t.loop].length);
      if (t.go || t.v > 0) { t.busy = BOARD; return; }
      const place = platformOf(land, t);
      if (place < 0 || place >= land.stations.length) return;
      t.busy -= dt;
      if (t.busy > 0) return;
      t.busy = BOARD;
      serve(land, state, t, i, place, events);
    });
    // Crossings: who is on them, and with whom.
    for (const cell of land.crossings) {
      const on = state.trains.filter((t) => { const loop = land.loops[t.loop]; const at = loop.findIndex((p) => p.cell === cell); return at >= 0 && covers(loop, t.d, long(t), at, -0.32); });
      const key = String(cell);
      if (on.length < 2) { state.ghosts = state.ghosts.filter((g) => g !== key); continue; }
      if (state.ghosts.includes(key)) continue; // they had their crash here already
      state.ghosts.push(key);
      state.crashes++;
      for (const t of on) Object.assign(t, { wreck: WRECK, go: false, v: 0 });
      events.push({ type: 'crash', cell, trains: on.map((t) => state.trains.indexOf(t)) });
      if (state.crashes >= LIVES) { state.over = true; events.push({ type: 'closed' }); return; }
    }
  }

  function serve(land, state, t, i, place, events) {
    for (const car of t.cars) {
      const k = car.load.findIndex((id) => wants(land, t.loop, place, id, true) === 'off');
      if (k < 0) continue;
      const [id] = car.load.splice(k, 1);
      if (land.items[id].to === place) {
        state.home++;
        events.push({ type: 'home', id, train: i, place });
        if (state.home === land.items.length) { state.over = state.won = true; events.push({ type: 'all' }); }
      } else { state.waiting[place].push(id); events.push({ type: 'off', id, train: i, place }); }
      return;
    }
    const list = state.waiting[place];
    for (let k = 0; k < list.length; k++) {
      const id = list[k];
      if (wants(land, t.loop, place, id, false) !== 'on') continue;
      const car = t.cars.find((c) => c.kind === land.items[id].kind && c.load.length < SEATS);
      if (!car) continue;
      list.splice(k, 1);
      car.load.push(id);
      events.push({ type: 'on', id, train: i, place });
      return;
    }
  }
  /** Whether somebody still gets on or off here. */
  function working(land, state, t) {
    const place = platformOf(land, t);
    if (place < 0 || place >= land.stations.length) return false;
    return t.cars.some((c) => c.load.some((id) => wants(land, t.loop, place, id, true) === 'off'))
      || state.waiting[place].some((id) => wants(land, t.loop, place, id, false) === 'on' && t.cars.some((c) => c.kind === land.items[id].kind && c.load.length < SEATS));
  }

  /** The train that stands at the shed, or -1. */
  const atShed = (land, state) => (land.shed ? state.trains.findIndex((t) => !t.go && t.v === 0 && !t.wreck && platformOf(land, t) === land.stations.length) : -1);
  /** Couples wagon k of the shed to the train that stands there. */
  function couple(land, state, k) {
    const t = state.trains[atShed(land, state)];
    if (state.over || !t || t.cars.length >= MOST || !state.stock[k]) return false;
    t.cars.push({ kind: state.stock.splice(k, 1)[0], load: [] });
    return true;
  }
  /** Leaves the last wagon at the shed, when it is empty. */
  function uncouple(land, state) {
    const t = state.trains[atShed(land, state)];
    if (state.over || !t || t.cars.length < 2 || t.cars[t.cars.length - 1].load.length) return false;
    state.stock.push(t.cars.pop().kind);
    return true;
  }

  /** A careful player who moves one train at a time and never waits on a crossing. Returns the end state. */
  function robot(land, most = 900) {
    const state = newGame(land);
    const events = [];
    const dt = 1 / 30;
    let idle = 0;
    for (let turn = 0; !state.over && state.clock < most && idle < land.loops.length * 3; turn = (turn + 1) % state.trains.length) {
      const t = state.trains[turn];
      const loop = land.loops[t.loop];
      const before = JSON.stringify([state.waiting, t.cars]);
      const stops = land.stations.map((e, i) => ({ i, by: e.by.find((b) => b.loop === t.loop) })).filter((e) => e.by);
      if (land.shed) { const by = land.shed.by.find((b) => b.loop === t.loop); if (by) stops.push({ i: land.stations.length, by }); }
      const run = (goal) => { // to a front position, all others standing still
        for (let guard = 0; guard < 4000 && !state.over; guard++) {
          const ahead = mod(goal - t.d, loop.length);
          if (ahead < 0.24 || ahead > loop.length - 0.1) break;
          t.go = true;
          step(land, state, dt, events);
        }
        t.go = false;
        while (t.v > 0 && !state.over) step(land, state, dt, events);
      };
      for (let round = 0; round < 2; round++) for (const e of stops.sort((a, b) => a.by.stop - b.by.stop)) {
        run(mod(e.by.stop + 0.95, loop.length));
        if (e.i === land.stations.length) while (t.cars.length < 3 && state.stock.length) if (!couple(land, state, 0)) break;
        while (working(land, state, t) && !state.over) step(land, state, dt, events);
      }
      if (state.over) break;
      const spots = loop.map((_, d) => d + 0.5).filter((d) => clear(land, t.loop, d, t.cars.length));
      if (!spots.length) return state;
      run(spots[0]);
      idle = JSON.stringify([state.waiting, t.cars]) === before ? idle + 1 : 0;
    }
    return state;
  }

  return { COLS, ROWS, DX, DY, LIVES, SEATS, HEAD, CAR, MOST, SPEED, shapeOf, makeLand, createLevel, newGame, platformOf, wants, toggle, step, working, atShed, couple, uncouple, covers, clear, long, robot };
});
