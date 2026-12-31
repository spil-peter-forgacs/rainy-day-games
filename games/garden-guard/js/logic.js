/*
 * Rules of Garden Guard, without any drawing. The garden has COLS x ROWS tiles. Visitors walk along paths to the cabbages
 * in the last row; plants beside the paths make them turn round and go home. Time runs in steps of STEP seconds, so the
 * same plants at the same moments always give the same game. A robot gardener has won every level.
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
  const [LAWN, PATH, STONE] = [0, 1, 2];

  /** power: what one hit takes away, every: seconds between hits, wide: hits all around the target, all: hits all in reach. */
  const PLANTS = {
    daisy: { name: 'Daisy', cost: 10, reach: 2.1, power: 2, every: 0.65, air: true, about: 'Quick little petals' },
    sprinkler: { name: 'Sprinkler', cost: 15, reach: 1.75, power: 0.35, every: 0.5, all: true, slow: 0.5, air: true, about: 'Wet visitors are slow' },
    thistle: { name: 'Thistle', cost: 22, reach: 1.3, power: 3.4, every: 0.85, all: true, about: 'Pricks all that pass by' },
    sunflower: { name: 'Sunflower', cost: 25, reach: 0, power: 0, every: 0, gives: 8, about: 'Eight seeds after each round' },
    pumpkin: { name: 'Pumpkins', cost: 38, reach: 3.1, power: 9, every: 2.1, wide: 0.95, about: 'Slow, far, and it splashes' },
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
  const reachOf = (plant) => (PLANTS[plant.kind].reach ? PLANTS[plant.kind].reach + plant.size * 0.18 : 0);

  function rng(seed) {
    let s = seed | 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- Levels ---------- */

  /** A path that winds down to the cabbages: lists of cells, from above the garden to its last row. */
  function wind(random, end) {
    let x = Math.floor(random() * COLS);
    let y = 0;
    const cells = [[x, 0]];
    const go = (nx, ny) => { while (x !== nx || y !== ny) { x += Math.sign(nx - x); y += Math.sign(ny - y); cells.push([x, y]); } };
    while (y < ROWS - 3) {
      go(x, Math.min(ROWS - 2, y + (random() < 0.7 || y === 0 ? 2 : 3)));
      if (y >= ROWS - 3) break;
      let nx = x;
      while (Math.abs(nx - x) < 3) nx = Math.floor(random() * COLS);
      go(nx, y);
    }
    go(end, y);
    go(end, ROWS - 1);
    return cells.map(([a, b]) => b * COLS + a);
  }
  function makeLevel(level, seed) {
    const random = rng(level * 7919 + seed * 104729);
    const end = 1 + Math.floor(random() * (COLS - 2));
    const paths = [wind(random, end)];
    if (level >= 9 && level % 3 === 0) paths.push(wind(random, end));
    const cells = new Array(COLS * ROWS).fill(LAWN);
    for (const path of paths) for (const c of path) cells[c] = PATH;
    const stones = Math.min(9, 2 + Math.floor(level / 3));
    for (let i = 0; i < stones; i++) { const c = Math.floor(random() * COLS * (ROWS - 1)); if (cells[c] === LAWN) cells[c] = STONE; }
    // The bed with the cabbages.
    for (let x = end - 1; x <= end + 1; x++) if (cells[(ROWS - 1) * COLS + x] === LAWN) cells[(ROWS - 1) * COLS + x] = STONE;
    const rounds = Math.min(10, 4 + Math.floor(level / 3));
    const hard = 1 + Math.min(level, 40) * 0.035;
    const waves = Array.from({ length: rounds }, (_, w) => {
      const list = [];
      let budget = (24 + w * 15 + w * w * 4.2) * hard * (paths.length > 1 ? 1.05 : 1);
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
      return list.map((v, i) => { const one = { kind: v.kind, at, path: i % paths.length }; at += v.gap; return one; });
    });
    return { level, end, paths, cells, waves, seeds: 40 + Math.min(20, level), hard: 1 + Math.min(level, 40) * 0.012 };
  }

  /* ---------- Playing ---------- */

  const newGame = (garden) => ({ clock: 0, wave: 0, running: false, since: 0, sent: 0, seeds: garden.seeds, cabbages: CABBAGES, plants: [], visitors: [], shots: [], id: 0, over: false, won: false, home: 0 });

  function whereAt(path, d) {
    const i = Math.max(0, Math.min(path.length - 1, Math.floor(d)));
    const a = path[i];
    const b = path[Math.min(path.length - 1, i + 1)];
    const t = Math.min(1, Math.max(0, d - i));
    const [ax, ay] = [a % COLS, Math.floor(a / COLS)];
    const [bx, by] = [b % COLS, Math.floor(b / COLS)];
    if (d < 0) return [ax + 0.5, ay + 0.5 + d];
    return [ax + (bx - ax) * t + 0.5, ay + (by - ay) * t + 0.5];
  }

  const free = (garden, state, c) => garden.cells[c] === LAWN && !state.plants.some((p) => p.c === c);
  function plant(garden, state, kind, c) {
    if (state.over || !free(garden, state, c) || state.seeds < price(kind, 0)) return false;
    state.seeds -= price(kind, 0);
    state.plants.push({ kind, c, x: (c % COLS) + 0.5, y: Math.floor(c / COLS) + 0.5, size: 0, wait: 0, paid: price(kind, 0), born: state.running ? -1 : state.wave, turn: 0 });
    return true;
  }
  function grow(state, c) {
    const p = state.plants.find((q) => q.c === c);
    if (!p || state.over || p.size > 1 || state.seeds < price(p.kind, p.size + 1)) return false;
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
  function step(garden, state, events) {
    if (state.over) return;
    state.clock += STEP;
    if (state.running) {
      state.since += STEP;
      const wave = garden.waves[state.wave];
      while (state.sent < wave.length && wave[state.sent].at <= state.since) {
        const { kind, path } = wave[state.sent++];
        const life = VISITORS[kind].life * garden.hard;
        const [x, y] = whereAt(garden.paths[path], -0.8);
        state.visitors.push({ id: ++state.id, kind, path, d: -0.8, life, full: life, slow: 0, hit: 0, x, y });
      }
    }
    for (const v of state.visitors) {
      const path = garden.paths[v.path];
      if (v.slow > 0) v.slow -= STEP;
      if (v.hit > 0) v.hit -= STEP;
      v.d += VISITORS[v.kind].speed * (v.slow > 0 ? 0.5 : 1) * STEP;
      [v.x, v.y] = whereAt(path, v.d);
      if (v.d >= path.length - 1) {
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
        const v = near.reduce((a, b) => (garden.paths[a.path].length - a.d < garden.paths[b.path].length - b.d ? a : b));
        const time = Math.hypot(v.x - p.x, v.y - p.y) / (k.wide ? 5 : 9);
        const [x, y] = k.wide ? whereAt(garden.paths[v.path], Math.min(garden.paths[v.path].length - 1, v.d + VISITORS[v.kind].speed * (v.slow > 0 ? 0.5 : 1) * time)) : [v.x, v.y];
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

  /** The best thing to do with the seeds: { kind, c } or { grow: c } or null to save up or go on. */
  function advise(garden, state) {
    const left = garden.waves.length - state.wave;
    const next = garden.waves[state.wave] || [];
    const flying = next.filter((v) => v.kind === 'butterfly').length / Math.max(1, next.length);
    const stout = next.filter((v) => v.kind === 'stout' || v.kind === 'mole').length / Math.max(1, next.length);
    const crowd = next.length / 12;
    const seen = (x, y, reach) => garden.paths.reduce((n, path) => n + path.reduce((k, c) => k + (Math.hypot((c % COLS) + 0.5 - x, Math.floor(c / COLS) + 0.5 - y) <= reach + 0.1 ? 1 : 0), 0), 0) / garden.paths.length;
    const worth = (kind, size, x, y) => {
      const k = PLANTS[kind];
      if (k.gives) return left > 3 && size === 0 && state.plants.filter((p) => p.kind === kind).length < Math.min(2, state.plants.length - 1) ? 14 : 0;
      const cover = seen(x, y, k.reach + size * 0.18);
      const ground = k.air ? 1 : 1 - flying;
      const many = k.all ? 1.3 + crowd * 0.5 : k.wide ? 1.5 + crowd * 0.5 : 1;
      const soft = k.slow ? 1 : (k.power * TIMES[size] - stout) / (k.power * TIMES[size]);
      let v = (k.power * TIMES[size] * soft / k.every) * cover * ground * many;
      if (k.slow) v += cover * 1.8 * (state.plants.some((p) => p.kind === kind && Math.hypot(p.x - x, p.y - y) < 2.5) ? 0.15 : 1) * Math.min(1, state.plants.length / 3);
      return v;
    };
    let best = null;
    const offer = (act, cost, value) => { const v = value / cost; if (!best || v > best.v) best = { act, cost, v }; };
    for (const p of state.plants) if (p.size < 2) offer({ grow: p.c }, price(p.kind, p.size + 1), PLANTS[p.kind].gives ? (left > 4 && p.size === 0 ? 11 : 0) : worth(p.kind, p.size + 1, p.x, p.y) - worth(p.kind, p.size, p.x, p.y));
    garden.cells.forEach((kind, c) => {
      if (!free(garden, state, c)) return;
      for (const k of KINDS) offer({ kind: k, c }, price(k, 0), worth(k, 0, (c % COLS) + 0.5, Math.floor(c / COLS) + 0.5) + (k === 'sunflower' ? 0.02 * (8 - seen((c % COLS) + 0.5, Math.floor(c / COLS) + 0.5, 1.6)) : 0));
    });
    return best && best.v > 0 && best.cost <= state.seeds ? best.act : null;
  }
  function robot(garden, record = null) {
    const state = newGame(garden);
    for (let i = 0; i < 90000 && !state.over; i++) {
      if (i % 15 === 0) for (let act = advise(garden, state); act; act = advise(garden, state)) { const ok = act.grow !== undefined ? grow(state, act.grow) : plant(garden, state, act.kind, act.c); if (record && ok) record.push([i, act]); if (!ok) break; }
      send(garden, state);
      step(garden, state, []);
    }
    return state;
  }

  // For every level the garden where the robot is neither bored nor lost, and what it got there.
  const PICKS = '0:547 0:550 0:547 0:542 0:514 0:539 5:351 0:413 1:484 5:471 0:343 9:389 0:418 0:394 6:452 4:481 1:459 2:433 7:495 2:458 3:498 4:495 6:407 1:509 6:504 2:354 7:506 2:449 1:440 0:490 2:517 2:512 2:488 3:529 2:334 2:473 2:456 7:395 5:444 4:498 2:553 2:501 3:463 3:469 1:359 2:486 6:408 9:405 1:457 5:408 2:399 5:408 2:438 10:449 1:363 1:498 0:350 2:445 0:562 2:452'.split(' ').map((s) => s.split(':').map(Number));
  function createLevel(level) {
    const n = level <= PICKS.length ? level : 21 + ((level - 21) % (PICKS.length - 20));
    const [seed, target] = PICKS[n - 1];
    return { ...makeLevel(n, seed), level, target };
  }

  return { COLS, ROWS, STEP, CABBAGES, LAWN, PATH, STONE, PLANTS, KINDS, VISITORS, TIMES, price, reachOf, back, makeLevel, createLevel, newGame, whereAt, free, plant, grow, dig, send, step, score, advise, robot };
});
