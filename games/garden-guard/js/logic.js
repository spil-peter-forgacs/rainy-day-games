/*
 * Rules of Garden Guard, without any drawing. The garden is an open lawn of COLS x ROWS tiles without a path. Visitors
 * come through the gates at the top and take the shortest way to the cabbages in the last row, round everything that is
 * planted: so the plants themselves are the maze. One may never close the way altogether. Butterflies just fly across.
 * Time runs in steps of STEP seconds, so the same plants at the same moments always give the same game.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 8;
  const ROWS = 11;
  const STEP = 1 / 30;
  const CABBAGES = 10;
  const [LAWN, STONE] = [0, 2];

  /** power: what one hit takes away, every: seconds between hits, wide: hits all around the target, all: hits all in reach. */
  const PLANTS = {
    hedge: { name: 'Hedge', cost: 1, reach: 0, power: 0, every: 0, last: 0, about: 'Only stands in the way, cheap' },
    daisy: { name: 'Daisy', cost: 14, reach: 2.1, power: 2, every: 0.65, air: true, about: 'Quick little petals' },
    sprinkler: { name: 'Sprinkler', cost: 18, reach: 1.75, power: 0.35, every: 0.5, all: true, slow: 0.5, air: true, about: 'Wet visitors are slow' },
    thistle: { name: 'Thistle', cost: 26, reach: 1.3, power: 3.4, every: 0.85, all: true, about: 'Pricks all that pass by' },
    sunflower: { name: 'Sunflower', cost: 28, reach: 0, power: 0, every: 0, gives: 8, about: 'Eight seeds after each round' },
    pumpkin: { name: 'Pumpkins', cost: 44, reach: 3.1, power: 9, every: 2.1, wide: 0.95, about: 'Slow, far, and it splashes' },
  };
  const KINDS = Object.keys(PLANTS);
  const VISITORS = {
    snail: { life: 9, speed: 0.75, gives: 2, eats: 1 },
    ladybird: { life: 6, speed: 1.55, gives: 2, eats: 1 },
    butterfly: { life: 8, speed: 1.05, gives: 3, eats: 1, flies: true },
    stout: { life: 34, speed: 0.5, gives: 6, eats: 2, shell: 1 },
    mole: { life: 190, speed: 0.38, gives: 25, eats: 4 },
  };
  const TIMES = [1, 1.9, 3.5]; // power of the three sizes
  const price = (kind, size) => Math.round(PLANTS[kind].cost * [1, 1.15, 2.1][size]); // to reach this size
  const sizes = (kind) => (PLANTS[kind].last === undefined ? 2 : PLANTS[kind].last);
  const reachOf = (plant) => (PLANTS[plant.kind].reach ? PLANTS[plant.kind].reach + plant.size * 0.18 : 0);

  function rng(seed) {
    let s = seed | 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- Levels ---------- */

  const xy = (c) => [c % COLS, Math.floor(c / COLS)];
  const GOAL = (ROWS - 1) * COLS;
  function sides(c) { const [x, y] = xy(c); const out = []; if (y < ROWS - 1) out.push(c + COLS); if (x > 0) out.push(c - 1); if (x < COLS - 1) out.push(c + 1); if (y > 0) out.push(c - COLS); return out; }
  /** Steps from every tile to the cabbages, -1 where one can't get there. `shut` is a list of tiles that count as planted. */
  function field(garden, plants, shut = []) {
    const dist = new Array(COLS * ROWS).fill(-1);
    const wall = new Set(shut);
    for (const p of plants) wall.add(p.c);
    const goal = GOAL + garden.end;
    dist[goal] = 0;
    const list = [goal];
    for (let i = 0; i < list.length; i++) for (const n of sides(list[i])) if (dist[n] < 0 && garden.cells[n] !== STONE && !wall.has(n)) { dist[n] = dist[list[i]] + 1; list.push(n); }
    return dist;
  }
  /** The tile after `c`: straight on where that is as short as anything else. */
  function onward(dist, c, from = -1) {
    let best = -1;
    for (const n of sides(c)) if (dist[n] >= 0 && dist[n] < dist[c] && (best < 0 || dist[n] < dist[best] || (from >= 0 && n - c === c - from))) best = n;
    return best;
  }
  /** The whole way from a gate to the cabbages. */
  function route(dist, gate) { const out = [gate]; let from = gate - COLS; while (dist[out[out.length - 1]] > 0) { const c = out[out.length - 1]; const n = onward(dist, c, from); if (n < 0) break; from = c; out.push(n); } return out; }

  function makeLevel(level, seed, tough = 1) {
    const random = rng(level * 7919 + seed * 104729);
    const end = 1 + Math.floor(random() * (COLS - 2));
    const gates = [Math.floor(random() * COLS)];
    if (level >= 8 && level % 3 === 2) { let g = gates[0]; while (Math.abs(g - gates[0]) < 3) g = Math.floor(random() * COLS); gates.push(g); }
    const cells = new Array(COLS * ROWS).fill(LAWN);
    for (const x of [end - 1, end + 1]) cells[GOAL + x] = STONE; // the bed with the cabbages
    const garden = { level, end, gates, cells };
    const stones = Math.min(10, 2 + Math.floor(level / 2));
    for (let i = 0; i < stones; i++) { const c = COLS + Math.floor(random() * COLS * (ROWS - 3)); if (cells[c] !== LAWN) continue; cells[c] = STONE; const dist = field(garden, []); if (cells.some((k, q) => k === LAWN && dist[q] < 0)) cells[c] = LAWN; }
    const rounds = Math.min(10, 4 + Math.floor(level / 3));
    const waves = Array.from({ length: rounds }, (_, w) => {
      const list = [];
      let budget = (26 + w * 17 + w * w * 5) * (1 + Math.min(level, 40) * 0.03);
      const may = ['snail'];
      if (level > 1 || w > 1) may.push('ladybird');
      if (level > 2 && w > 0) may.push('butterfly');
      if (level > 3 && w > 1) may.push('stout');
      const theme = may[Math.floor(random() * may.length)];
      if (level > 4 && w === rounds - 1) { list.push({ kind: 'mole', gap: 1.5 }); budget -= 120; }
      while (budget > 0) {
        const kind = random() < 0.5 ? theme : may[Math.floor(random() * may.length)];
        const v = VISITORS[kind];
        list.push({ kind, gap: { snail: 0.95, ladybird: 0.6, butterfly: 0.85, stout: 1.7 }[kind] * (0.75 + random() * 0.5) });
        budget -= v.life * (v.speed > 1 ? 1.5 : 1) * (v.shell ? 1.25 : 1);
      }
      let at = 0;
      return list.map((v, i) => { const one = { kind: v.kind, at, gate: i % gates.length }; at += v.gap; return one; });
    });
    return { ...garden, waves, seeds: level === 1 ? 90 : 60 + Math.min(20, level), hard: tough };
  }

  /* ---------- Playing ---------- */

  const newGame = (garden) => ({ clock: 0, wave: 0, running: false, since: 0, sent: 0, seeds: garden.seeds, cabbages: CABBAGES, plants: [], visitors: [], shots: [], id: 0, over: false, won: false, home: 0 });

  const inBed = (garden, c) => Math.floor(c / COLS) === ROWS - 1 && Math.abs((c % COLS) - garden.end) < 2;
  /** Why nothing can be planted on a tile: '' when it can, 'taken', 'gate', 'visitor' or 'closed' when no way would be left.
   *  Everything else may grow out of a hedge. */
  function trouble(garden, state, c, kind = 'hedge') {
    const there = state.plants.find((p) => p.c === c);
    if (there && there.kind === 'hedge' && kind !== 'hedge') return '';
    if (c < 0 || garden.cells[c] !== LAWN || inBed(garden, c) || there) return 'taken';
    if (garden.gates.includes(c)) return 'gate';
    const walkers = state.visitors.filter((v) => !VISITORS[v.kind].flies);
    if (walkers.some((v) => v.c === c || v.n === c)) return 'visitor';
    const dist = field(garden, state.plants, [c]);
    return garden.gates.every((g) => dist[g] >= 0) && walkers.every((v) => dist[v.n] >= 0) ? '' : 'closed';
  }
  const free = (garden, state, c, kind) => !trouble(garden, state, c, kind);
  function plant(garden, state, kind, c) {
    if (state.over || state.seeds < price(kind, 0) || !free(garden, state, c, kind)) return false;
    state.seeds -= price(kind, 0);
    state.plants = state.plants.filter((p) => p.c !== c);
    state.plants.push({ kind, c, x: (c % COLS) + 0.5, y: Math.floor(c / COLS) + 0.5, size: 0, wait: 0, paid: price(kind, 0), born: state.running ? -1 : state.wave, turn: 0 });
    return true;
  }
  function grow(state, c) {
    const p = state.plants.find((q) => q.c === c);
    if (!p || state.over || p.size >= sizes(p.kind) || state.seeds < price(p.kind, p.size + 1)) return false;
    state.seeds -= price(p.kind, p.size + 1);
    p.paid += price(p.kind, p.size + 1);
    p.size++;
    if (state.running) p.born = -1;
    return true;
  }
  /** Seeds one gets back; all of them as long as nobody has come since. */
  const back = (state, p) => (!state.running && p.born === state.wave ? p.paid : Math.floor(p.paid * 0.7));
  function dig(state, c) {
    const p = state.plants.find((q) => q.c === c);
    if (!p || state.over) return false;
    state.seeds += back(state, p);
    state.plants = state.plants.filter((q) => q !== p);
    return true;
  }
  function send(garden, state) {
    if (state.running || state.over || state.wave >= garden.waves.length) return false;
    state.running = true;
    state.since = 0;
    state.sent = 0;
    return true;
  }

  function hurt(state, v, power, events) {
    if (v.life <= 0) return;
    v.life -= Math.max(0.2, power - (VISITORS[v.kind].shell || 0));
    v.hit = 0.15;
    if (v.life <= 0) { state.seeds += VISITORS[v.kind].gives; state.home++; events.push({ type: 'home', kind: v.kind, x: v.x, y: v.y, gives: VISITORS[v.kind].gives }); }
  }
  /** Puts a visitor in front of a gate. It walks from tile `c` to tile `n`; `t` tells how far it is, `left` how far to go. */
  function arrive(garden, state, kind, gate) {
    const life = VISITORS[kind].life * garden.hard;
    const g = garden.gates[gate];
    state.visitors.push({ id: ++state.id, kind, c: g - COLS, n: g, t: 0.2, left: 99, life, full: life, slow: 0, hit: 0, x: g + 0.5, y: -0.3, tx: g + 0.5, ty: 0.5 });
  }
  function move(garden, dist, v, way) {
    const goal = GOAL + garden.end;
    if (VISITORS[v.kind].flies) {
      const [gx, gy] = [garden.end + 0.5, ROWS - 0.5];
      const d = Math.hypot(gx - v.x, gy - v.y);
      v.left = Math.max(0, d - way);
      v.x += ((gx - v.x) / (d || 1)) * Math.min(d, way);
      v.y += ((gy - v.y) / (d || 1)) * Math.min(d, way);
      [v.tx, v.ty] = [gx, gy];
      return v.left <= 0.02;
    }
    v.t += way;
    while (v.t >= 1) {
      if (v.n === goal) return true;
      v.t -= 1;
      const next = onward(dist, v.n, v.c);
      v.c = v.n;
      if (next >= 0) v.n = next;
    }
    const [ax, ay] = v.c < 0 ? [v.n % COLS, -1] : xy(v.c);
    const [bx, by] = xy(v.n);
    v.x = ax + (bx - ax) * v.t + 0.5;
    v.y = ay + (by - ay) * v.t + 0.5;
    [v.tx, v.ty] = [bx + 0.5, by + 0.5];
    v.left = dist[v.n] + 1 - v.t;
    return false;
  }
  function step(garden, state, events) {
    if (state.over) return;
    state.clock += STEP;
    if (state.running) {
      state.since += STEP;
      const wave = garden.waves[state.wave];
      while (state.sent < wave.length && wave[state.sent].at <= state.since) { const { kind, gate } = wave[state.sent++]; arrive(garden, state, kind, gate); }
    }
    const dist = state.visitors.length ? field(garden, state.plants) : null;
    for (const v of state.visitors) {
      if (v.slow > 0) v.slow -= STEP;
      if (v.hit > 0) v.hit -= STEP;
      if (move(garden, dist, v, VISITORS[v.kind].speed * (v.slow > 0 ? 0.5 : 1) * STEP)) {
        const n = Math.min(state.cabbages, VISITORS[v.kind].eats);
        state.cabbages -= n;
        v.life = 0;
        events.push({ type: 'eaten', n, x: v.x, y: v.y });
      }
    }
    state.visitors = state.visitors.filter((v) => v.life > 0);
    for (const p of state.plants) {
      const k = PLANTS[p.kind];
      if (!k.every) continue;
      p.wait -= STEP;
      if (p.wait > 0) continue;
      const reach = reachOf(p);
      const near = state.visitors.filter((v) => v.life > 0 && (k.air || !VISITORS[v.kind].flies) && Math.hypot(v.x - p.x, v.y - p.y) <= reach + 0.2);
      if (!near.length) continue;
      p.wait = k.every;
      const power = k.power * TIMES[p.size];
      if (k.all) {
        for (const v of near) { if (k.slow) v.slow = Math.max(v.slow, 0.75 + p.size * 0.35); hurt(state, v, k.slow ? power + (VISITORS[v.kind].shell || 0) : power, events); }
        events.push({ type: p.kind, x: p.x, y: p.y, reach });
      } else {
        // The one that has come furthest.
        const v = near.reduce((a, b) => (a.left < b.left ? a : b));
        const time = Math.hypot(v.x - p.x, v.y - p.y) / (k.wide ? 5 : 9);
        let [x, y] = [v.x, v.y];
        if (k.wide) { const later = { ...v }; if (!move(garden, dist, later, VISITORS[v.kind].speed * (v.slow > 0 ? 0.5 : 1) * time)) [x, y] = [later.x, later.y]; }
        p.turn = Math.atan2(y - p.y, x - p.x);
        state.shots.push({ kind: p.kind, id: v.id, fromX: p.x, fromY: p.y, x, y, time, left: time, power, wide: k.wide });
        events.push({ type: p.kind, x: p.x, y: p.y });
      }
    }
    for (const s of state.shots) {
      s.left -= STEP;
      const goal = state.visitors.find((v) => v.id === s.id);
      if (!s.wide && goal) { s.x = goal.x; s.y = goal.y; }
      if (s.left > 0) continue;
      if (s.wide) { for (const v of state.visitors) if (!VISITORS[v.kind].flies && Math.hypot(v.x - s.x, v.y - s.y) <= s.wide) hurt(state, v, s.power, events); events.push({ type: 'splash', x: s.x, y: s.y, r: s.wide }); } else if (goal) hurt(state, goal, s.power, events);
    }
    state.shots = state.shots.filter((s) => s.left > 0);
    state.visitors = state.visitors.filter((v) => v.life > 0);
    if (state.cabbages <= 0) { state.over = true; events.push({ type: 'lost' }); return; }
    if (state.running && state.sent >= garden.waves[state.wave].length && !state.visitors.length) {
      state.running = false;
      state.wave++;
      const gives = 10 + state.wave * 2;
      const sun = state.plants.reduce((n, p) => n + (PLANTS[p.kind].gives ? PLANTS[p.kind].gives * [1, 2, 3.5][p.size] : 0), 0);
      state.seeds += gives + sun;
      events.push({ type: 'round', gives: gives + sun, wave: state.wave });
      if (state.wave >= garden.waves.length) { state.over = true; state.won = true; events.push({ type: 'won' }); }
    }
  }
  /** What a finished garden is worth. */
  const score = (state) => state.cabbages * 50 + Math.floor(state.seeds);

  /* ---------- The robot gardener ---------- */

  /** What the plants could do to those who walk these ways and to those who fly these lines. `who`: shares that fly or wear helmets. */
  function strength(plants, ways, lines, who) {
    let [walk, air] = [0, 0];
    const near = (list, p, reach) => { let n = 0; for (const way of list) for (const [x, y] of way) if (Math.hypot(x - p.x, y - p.y) <= reach) n++; return n / list.length; };
    for (const p of plants) {
      const k = PLANTS[p.kind];
      if (!k.every) continue;
      const reach = reachOf(p) + 0.1;
      const power = k.power * TIMES[p.size];
      const many = k.all ? 1.5 : k.wide ? 1.7 : 1;
      const hit = (((k.slow ? power : Math.max(0.2, power - who.stout)) / k.every) * many + (k.slow ? 1.4 : 0));
      walk += hit * near(ways, p, reach);
      if (k.air && who.fly) air += hit * near(lines, p, reach);
    }
    return who.fly ? 1 / ((1 - who.fly) / (walk + 1) + who.fly / (air + 1)) : walk + 1;
  }
  /** The robot's plan: rows of hedges with a gap at one end each, in turns, placed so that the way gets as long as possible. */
  const plans = new WeakMap();
  function walls(garden) {
    if (plans.has(garden)) return plans.get(garden);
    let best = { long: 0, rows: [] };
    for (const ys of [[2, 4, 6, 8], [1, 3, 5, 7, 9], [2, 4, 7, 9], [2, 5, 7, 9], [3, 5, 7, 9], [2, 4, 6], [3, 5, 7], [3, 6, 8], [4, 6, 8], [3, 6], [4, 7]]) for (const flip of [0, 1]) {
      const rows = ys.map((y, i) => { const right = i % 2 === flip; return Array.from({ length: COLS - 1 }, (_, x) => y * COLS + (right ? x : COLS - 1 - x)).filter((c) => garden.cells[c] === LAWN); });
      const dist = field(garden, [], rows.flat());
      if (garden.gates.some((g) => dist[g] < 0 || rows.flat().includes(g))) continue;
      const long = garden.gates.reduce((n, g) => n + dist[g], 0) / garden.gates.length;
      if (long > best.long + 0.5) best = { long, rows };
    }
    plans.set(garden, best.rows);
    return best.rows;
  }
  /** The best thing to do with the seeds: { kind, c } or { grow: c } or null to save up or go on. `maze`: how much it likes walls, 0 not at all. */
  function advise(garden, state, maze = 8) {
    const left = garden.waves.length - state.wave;
    const share = (kinds) => { const parts = garden.waves.slice(state.wave, state.wave + 2).map((w) => w.reduce((n, v) => n + (kinds.includes(v.kind) ? VISITORS[v.kind].life : 0), 0) / w.reduce((n, v) => n + VISITORS[v.kind].life, 0)); return Math.max(0, ...parts); };
    const who = { fly: Math.min(0.8, share(['butterfly'])), stout: share(['stout', 'mole']) };
    const spots = (way) => way.map((c) => [(c % COLS) + 0.5, Math.floor(c / COLS) + 0.5]);
    const ways = (dist) => garden.gates.map((g) => route(dist, g));
    const lines = garden.gates.map((g) => Array.from({ length: ROWS }, (_, i) => [g + 0.5 + ((garden.end - g) * i) / (ROWS - 1), i + 0.5]));
    const value = (plants, way) => strength(plants, way.map(spots), lines, who);
    const now = ways(field(garden, state.plants));
    const base = value(state.plants, now);
    const fighters = state.plants.filter((p) => PLANTS[p.kind].every).length;
    let best = null;
    const offer = (act, cost, value, need = cost) => { const v = value / cost; if (v > 0 && (!best || v > best.v)) best = { act, need, v }; };
    const own = state.plants.filter((p) => p.kind === 'sunflower').length;
    const tiles = new Set(maze ? walls(garden).flat() : []);
    for (const p of state.plants) if (p.size < sizes(p.kind)) offer({ grow: p.c }, price(p.kind, p.size + 1), PLANTS[p.kind].gives ? (left > 4 && !p.size ? 11 : 0) : value(state.plants.map((q) => (q === p ? { ...p, size: p.size + 1 } : q)), now) - base);
    for (let c = COLS; c < GOAL; c++) {
      const hedged = state.plants.some((p) => p.c === c && p.kind === 'hedge');
      if (garden.cells[c] !== LAWN || (!hedged && state.plants.some((p) => p.c === c))) continue;
      const wall = tiles.has(c);
      if (maze && !wall) continue; // keep the lanes free
      const dist = field(garden, state.plants, [c]);
      if (garden.gates.some((g) => dist[g] < 0) || (!hedged && !free(garden, state, c))) continue;
      const then = ways(dist);
      const [x, y] = [(c % COLS) + 0.5, Math.floor(c / COLS) + 0.5];
      for (const kind of KINDS) {
        if (kind === 'hedge') continue;
        const one = PLANTS[kind].gives ? (left > 3 && own < 2 && fighters > 1 ? 15 : 0) : value(state.plants.concat({ kind, c, x, y, size: 0 }), then) - base;
        offer({ kind, c }, price(kind, 0), one + (wall && !hedged && one > 0 ? 1 : 0));
      }
    }
    if (maze) {
      for (const wall of walls(garden)) {
        const rest = wall.filter((c) => garden.cells[c] === LAWN && !state.plants.some((p) => p.c === c));
        const fits = rest.filter((c) => free(garden, state, c));
        if (!rest.length || fits.length < rest.length) continue;
        const dist = field(garden, state.plants, rest);
        if (garden.gates.some((g) => dist[g] < 0)) continue;
        const cost = rest.length * PLANTS.hedge.cost;
        offer({ kind: 'hedge', c: rest[0] }, cost, (value(state.plants, ways(dist)) - base + 3) * maze, state.running ? cost : PLANTS.hedge.cost);
      }
    }
    return best && best.need <= state.seeds ? best.act : null;
  }
  function robot(garden, maze = 8) {
    const state = newGame(garden);
    for (let i = 0; i < 90000 && !state.over; i++) {
      if (!state.running || i % 30 === 0) for (let act = advise(garden, state, maze); act; act = advise(garden, state, maze)) if (!(act.grow !== undefined ? grow(state, act.grow) : plant(garden, state, act.kind, act.c))) break;
      send(garden, state);
      step(garden, state, []);
    }
    return state;
  }

  // For every level the garden, how long the visitors hold out in hundredths, and what the robot got there.
  const PICKS = '0:160:520 4:200:542 0:240:527 0:279:458 0:279:556 0:279:550 1:234:589 1:234:567 7:324:473 19:369:534 0:234:509 31:369:487 11:324:444 27:414:487 14:369:600 4:369:559 8:468:487 37:414:563 31:279:558 18:234:633 33:414:477 20:369:614 14:414:542 9:414:511 4:414:500 3:369:494 10:369:674 14:279:546 37:369:496 24:414:918 1:369:596 18:414:553 10:369:552 11:324:584 23:234:821 4:324:774 12:369:770 9:324:568 21:324:818 1:414:588 39:414:511 1:324:527 5:324:478 0:279:797 6:324:495 4:324:601 4:369:541 0:324:951 0:369:567 1:468:566 26:324:585 6:279:569 1:369:759 11:279:540 11:324:606 1:369:447 22:279:467 38:324:521 5:369:539 10:324:640'.split(' ').map((s) => s.split(':').map(Number));
  function createLevel(level) {
    const n = level <= PICKS.length ? level : 21 + ((level - 21) % (PICKS.length - 20));
    const [seed, tough, target] = PICKS[n - 1];
    return { ...makeLevel(n, seed, tough / 100), level, target };
  }

  return { COLS, ROWS, STEP, CABBAGES, LAWN, STONE, GOAL, PLANTS, KINDS, VISITORS, TIMES, price, reachOf, back, makeLevel, createLevel, newGame, sizes, field, onward, route, inBed, trouble, free, plant, grow, dig, send, step, score, walls, advise, robot };
});
