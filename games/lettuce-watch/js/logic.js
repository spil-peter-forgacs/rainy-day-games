/*
 * Rules, waves and computer player of Lettuce Watch, without any drawing.
 *
 * The garden has COLS x ROWS cells. Snails follow the path from cell to cell; animals stand on
 * the grass and look after everything within their reach. Lengths are in cells, times in seconds.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 8;
  const ROWS = 11;
  const STEP = 1 / 30;
  const LETTUCES = 10;
  const LAST = 60; // levels with their own number in TABLE

  // Three strengths each. `slow` is what is left of the speed, `area` hits everything in reach.
  const ANIMALS = [
    { id: 'frog', name: 'Frog', cost: [50, 60, 110], reach: [1.9, 2.1, 2.4], hit: [9, 18, 38], rest: 0.75 },
    { id: 'sprinkler', name: 'Sprinkler', cost: [60, 55, 90], reach: [1.8, 2.1, 2.4], hit: [2, 4, 9], rest: 0.9, area: true, slow: [0.6, 0.5, 0.42] },
    { id: 'hedgehog', name: 'Hedgehog', cost: [90, 90, 160], reach: [1.55, 1.7, 1.9], hit: [11, 22, 46], rest: 1.25, area: true },
    { id: 'thrush', name: 'Thrush', cost: [120, 120, 220], reach: [3.6, 4.1, 4.8], hit: [42, 90, 190], rest: 2.1, strongest: true },
  ];
  const PESTS = {
    snail: { hp: 26, speed: 0.8, coins: 6, size: 1 },
    slug: { hp: 17, speed: 1.45, coins: 5, size: 0.85 },
    armour: { hp: 85, speed: 0.55, coins: 13, size: 1.25, shell: 5 }, // every hit counts for less
    king: { hp: 420, speed: 0.42, coins: 60, size: 1.75, shell: 3, eats: 3 },
  };

  // Corners of the paths, from the edge to the lettuces.
  const PATHS = [
    [[-1, 1], [6, 1], [6, 4], [1, 4], [1, 7], [6, 7], [6, 9]],
    [[2, -1], [2, 3], [6, 3], [6, 6], [1, 6], [1, 9], [5, 9]],
    [[-1, 2], [3, 2], [3, 8], [6, 8], [6, 1]],
    [[4, -1], [4, 1], [1, 1], [1, 5], [6, 5], [6, 9], [2, 9]],
    [[-1, 9], [6, 9], [6, 6], [1, 6], [1, 3], [6, 3], [6, 1]],
    [[1, -1], [1, 9], [6, 9], [6, 1], [3, 1], [3, 6]],
  ];

  function makePath(corners) {
    const cells = [];
    for (let i = 1; i < corners.length; i++) {
      const [[x, y], [u, v]] = [corners[i - 1], corners[i]];
      const n = Math.abs(u - x) + Math.abs(v - y);
      for (let k = i === 1 ? 0 : 1; k <= n; k++) cells.push([x + ((u - x) * k) / n, y + ((v - y) * k) / n]);
    }
    return cells;
  }

  function roll(seed) {
    const next = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(next ^ (next >>> 15), 1 | next);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
  }
  function rng(seed) { let s = seed; return () => { const [v, n] = roll(s); s = n; return v; }; }

  /* ---------- Levels ---------- */

  // How tough the pests are, in hundredths, for levels 1 to LAST.
  const TABLE = ('58 87 66 67 57 93 53 60 60 56 62 102 54 65 80 81 68 101 60 71 79 80 74 110 60 77 71 95 80 108 79 83 '
    + '84 85 86 127 77 89 81 82 91 135 75 94 95 115 95 127 77 87 79 115 87 127 70 79 95 115 115 169').split(' ').map(Number);

  /** After LAST come levels 41 to 60 again, turned around. */
  const same = (number) => (number > LAST ? 41 + ((number - LAST - 1) % 20) : number);

  function makeLevel(number, tough) {
    const n = same(number);
    const random = rng(n * 4817 + 3);
    const flip = (Math.floor((n - 1) / PATHS.length) + (number > LAST ? 1 : 0)) % 2 === 1;
    const path = makePath(PATHS[(n - 1) % PATHS.length]).map(([x, y]) => [flip ? COLS - 1 - x : x, y]);
    const taken = new Set(path.map(([x, y]) => (x >= 0 && y >= 0 && x < COLS && y < ROWS ? y * COLS + x : -1)));
    // A few stones and bushes where nothing can stand.
    const blocked = new Set();
    for (let i = 0; i < 4 + (n % 4) * 2; i++) {
      const c = Math.floor(random() * COLS * ROWS);
      if (!taken.has(c)) blocked.add(c);
    }
    const count = Math.min(5 + Math.floor(n / 4), 12);
    const waves = [];
    for (let w = 0; w < count; w++) {
      const list = [];
      const size = Math.round(5 + w * 1.1 + n * 0.08);
      const kind = w < 1 ? 0 : random();
      for (let i = 0; i < size; i++) {
        const slugs = n >= 2 && kind > 0.45 && kind < 0.75;
        const mixed = n >= 3 && w >= 2 && i % 4 === 3;
        list.push(mixed ? 'armour' : slugs ? 'slug' : i % 5 === 4 && n >= 2 && w ? 'slug' : 'snail');
      }
      if (w === count - 1 && n >= 4) list.push('king');
      waves.push({ list, gap: (kind > 0.45 && kind < 0.75 ? 0.62 : 0.95) - Math.min(0.2, w * 0.02) });
    }
    return {
      number, path, taken, blocked, waves, tough,
      fresh: {
        clock: 0, wave: 0, sent: 0, wait: 0, running: false, coins: n < 3 ? 160 : 190, lettuces: LETTUCES,
        pests: [], animals: [], next: 1, over: false, won: false,
      },
    };
  }

  const createLevel = (number) => makeLevel(number, TABLE[same(number) - 1] / 100);
  const copy = (s) => ({ ...s, pests: s.pests.map((p) => ({ ...p })), animals: s.animals.map((a) => ({ ...a })) });

  /* ---------- Playing ---------- */

  const spot = (level, d) => {
    const i = Math.max(0, Math.min(level.path.length - 2, Math.floor(d)));
    const [[x, y], [u, v]] = [level.path[i], level.path[i + 1]];
    const t = d - i;
    return [x + (u - x) * t, y + (v - y) * t, u - x, v - y];
  };

  const canStand = (level, state, cell) => !level.taken.has(cell) && !level.blocked.has(cell) && !state.animals.some((a) => a.cell === cell);
  const costOf = (kind, rank = 0) => (rank < 3 ? ANIMALS[kind].cost[rank] : Infinity);
  const worthOf = (a) => Math.floor(ANIMALS[a.kind].cost.slice(0, a.rank + 1).reduce((x, y) => x + y) * 0.7);

  function place(level, state, kind, cell) {
    if (state.over || state.coins < costOf(kind) || !canStand(level, state, cell)) return false;
    state.coins -= costOf(kind);
    state.animals.push({ id: state.next++, kind, cell, rank: 0, rest: 0 });
    return true;
  }

  function train(state, animal) {
    const cost = costOf(animal.kind, animal.rank + 1);
    if (state.over || state.coins < cost) return false;
    state.coins -= cost;
    animal.rank++;
    return true;
  }

  function release(state, animal) {
    state.coins += worthOf(animal);
    state.animals = state.animals.filter((a) => a !== animal);
  }

  function startWave(level, state) {
    if (state.running || state.over || state.wave >= level.waves.length) return false;
    Object.assign(state, { running: true, sent: 0, wait: 0 });
    return true;
  }

  function harm(level, state, p, amount, events) {
    const { shell = 0, coins } = PESTS[p.type];
    p.hp -= Math.max(1, amount - shell);
    if (p.hp > 0 || p.gone) return;
    p.gone = true;
    state.coins += coins;
    const [x, y] = spot(level, p.d);
    events.push({ type: 'gone', x, y, pest: p.type, coins });
  }

  function step(level, state, events) {
    if (state.over) return;
    state.clock += STEP;
    const wave = level.waves[state.wave];
    if (state.running && state.sent < wave.list.length) {
      state.wait -= STEP;
      if (state.wait <= 0) {
        const type = wave.list[state.sent++];
        const hp = Math.round(PESTS[type].hp * level.tough * (1 + state.wave * 0.17));
        state.pests.push({ id: state.next++, type, hp, full: hp, d: 0, cold: 0, slow: 1 });
        state.wait = type === 'armour' ? wave.gap * 1.5 : wave.gap;
      }
    }

    for (const p of state.pests) {
      p.cold -= STEP;
      p.d += PESTS[p.type].speed * (p.cold > 0 ? p.slow : 1) * STEP;
      if (p.d < level.path.length - 1.3) continue;
      p.gone = true;
      const eats = PESTS[p.type].eats || 1;
      state.lettuces = Math.max(0, state.lettuces - eats);
      events.push({ type: 'eaten', eats });
    }

    for (const a of state.animals) {
      a.rest -= STEP;
      if (a.rest > 0) continue;
      const kind = ANIMALS[a.kind];
      const [x, y] = [a.cell % COLS, Math.floor(a.cell / COLS)];
      const near = state.pests.filter((p) => {
        if (p.gone || p.d < 0.4) return false;
        const [u, v] = spot(level, p.d);
        return Math.hypot(u - x, v - y) <= kind.reach[a.rank];
      });
      if (!near.length) continue;
      a.rest = kind.rest;
      // The one furthest along, or for the thrush the strongest.
      const first = near.reduce((best, p) => ((kind.strongest ? p.hp - best.hp || p.d - best.d : p.d - best.d) > 0 ? p : best));
      const targets = kind.area ? near : [first];
      events.push({ type: 'act', id: a.id, kind: a.kind, x, y, targets: targets.map((p) => spot(level, p.d).slice(0, 2)) });
      for (const p of targets) {
        if (kind.slow) { p.slow = p.cold > 0 ? Math.min(p.slow, kind.slow[a.rank]) : kind.slow[a.rank]; p.cold = 1.3; }
        harm(level, state, p, kind.hit[a.rank], events);
      }
    }
    state.pests = state.pests.filter((p) => !p.gone);

    if (!state.lettuces) { state.over = true; events.push({ type: 'lost' }); return; }
    if (state.running && state.sent === wave.list.length && !state.pests.length) {
      state.running = false;
      state.wave++;
      const bonus = 20 + state.wave * 4;
      state.coins += bonus;
      events.push({ type: 'wave', bonus });
      if (state.wave === level.waves.length) { state.over = true; state.won = true; events.push({ type: 'won' }); }
    }
  }

  /* ---------- Computer player, also used for hints ---------- */

  /** How much path an animal would see from a cell. */
  function view(level, cell, reach) {
    const [x, y] = [cell % COLS, Math.floor(cell / COLS)];
    let seen = 0;
    for (let d = 1; d < level.path.length - 1.5; d += 0.5) {
      const [u, v] = spot(level, d);
      if (Math.hypot(u - x, v - y) <= reach) seen += 0.5;
    }
    return seen;
  }

  /** What to do with the coins: { kind, cell }, { train: animal }, or null to save up. */
  function advise(level, state) {
    const count = (kind) => state.animals.filter((a) => a.kind === kind).length;
    const frogs = count(0);
    const plan = !frogs ? 0 : count(1) * 4 < frogs + count(2) && frogs > 1 ? 1 : count(3) * 4 < state.animals.length && state.animals.length > 4 ? 3 : count(2) * 1.6 < frogs && state.wave > 0 ? 2 : 0;
    // Make the best animals stronger once there are a few.
    const strong = state.animals.filter((a) => a.rank < 2).map((a) => ({ a, value: (view(level, a.cell, ANIMALS[a.kind].reach[a.rank]) * (a.rank ? 0.9 : 1.15)) / costOf(a.kind, a.rank + 1) })).sort((p, q) => q.value - p.value)[0];
    if (strong && state.animals.length >= 5 + state.wave * 0.6) return state.coins >= costOf(strong.a.kind, strong.a.rank + 1) ? { train: strong.a } : null;
    let best = null;
    for (let cell = 0; cell < COLS * ROWS; cell++) {
      if (!canStand(level, state, cell)) continue;
      const seen = view(level, cell, ANIMALS[plan].reach[0]);
      if (!best || seen > best.seen) best = { seen, kind: plan, cell };
    }
    if (!best || best.seen < 1) return strong && state.coins >= costOf(strong.a.kind, strong.a.rank + 1) ? { train: strong.a } : null;
    return state.coins >= costOf(plan) ? best : null;
  }

  function follow(level, state, advice) {
    return advice.train ? train(state, advice.train) : place(level, state, advice.kind, advice.cell);
  }

  /** Plays a whole level, building between and during waves. Returns the end state. */
  function robot(level) {
    const state = copy(level.fresh);
    let think = 0;
    while (!state.over && state.clock < 3000) {
      if ((think -= STEP) <= 0) {
        think = 0.5;
        const advice = advise(level, state);
        if (advice) { follow(level, state, advice); think = 0; continue; }
        if (!state.running) startWave(level, state);
      }
      step(level, state, []);
    }
    return state;
  }

  return { COLS, ROWS, STEP, LETTUCES, LAST, ANIMALS, PESTS, makeLevel, createLevel, copy, spot, canStand, costOf, worthOf, place, train, release, startWave, step, advise, follow, robot };
});
