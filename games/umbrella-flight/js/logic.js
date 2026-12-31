/* The rules of the flight, without any drawing. The field is 10 wide; y counts down from the umbrella.
   Everything is known beforehand: a drop falls past from above and is at the umbrella at its time `at`,
   a thundercloud comes from below and is there at its time `at`. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WIDE = 10;
  const EDGE = 1.2; // the umbrella stays this far from the sides
  const STEP = 1 / 60;
  const HEARTS = 3;
  const REACH = 1.45; // how far from the middle the umbrella catches a drop
  const TOUCH = 0.8; // and how far beyond its own half a thundercloud touches
  const TALL = 1.25; // a cloud is beside us this far above and below
  const SPEED = 12;
  const COLOURS = 6;

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /** How hard a level is. New things come one by one. */
  function shapeOf(number) {
    const k = Math.min(1, (number - 1) / 60);
    const rest = number % 5 === 0 ? 0.8 : 1; // every fifth level is a bit easier
    return {
      length: Math.round(24 + 26 * Math.min(1, (number - 1) / 25)),
      colours: number < 3 ? 2 : number < 12 ? 3 : number < 30 ? 4 : 5,
      gap: (0.95 - 0.4 * k) / rest, // seconds between right drops
      fall: 3.7 + 2.2 * k,
      rise: 2.7 + 1.9 * k,
      wrong: number < 4 ? 0 : (0.3 + 0.55 * k) * rest, // wrong drops for every right one
      storm: number < 3 ? 0 : (0.16 + 0.24 * k) * rest, // clouds a second
      wind: number < 7 ? 0 : 1.1 + 1.9 * k,
      part: 0.62 + 0.23 * k, // of what the robot catches is wanted
    };
  }

  function createFlight(number) {
    const intro = number === 0;
    const shape = intro ? { length: 17, colours: 5, gap: 0.8, fall: 3.6, rise: 2.7, wrong: 0, storm: 0, wind: 0, part: 0 } : shapeOf(number);
    const random = rng(number * 7 + 3);
    const { length } = shape;
    const order = Array.from({ length: COLOURS }, (_, i) => i).map((c) => [random(), c]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    const right = order.slice(0, shape.colours);
    const wrong = order.slice(shape.colours, shape.colours + 1 + (number > 20 ? 1 : 0));
    const [first, end] = [intro ? 2.2 : 2.6, length - (intro ? 3.6 : 3.2)];

    // A winding way through the rain. The right drops lie on it, everything else stays off it.
    const way = [[0, WIDE / 2]];
    const drops = [];
    for (let t = first; t < end; t += shape.gap * (0.7 + random() * 0.6)) {
      const [t0, x0] = way[way.length - 1];
      const most = Math.min(6, 1.2 + (t - t0) * (3.4 + Math.min(2.4, number / 25)));
      const x = clamp(x0 + (random() * 2 - 1) * most, EDGE, WIDE - EDGE);
      way.push([t, x]);
      drops.push({ at: t, x: clamp(x + (random() - 0.5), 0.6, WIDE - 0.6), c: right[Math.floor(random() * right.length)], v: shape.fall });
    }
    way.push([length, way[way.length - 1][1]]);
    const wayAt = (t) => {
      const i = Math.max(1, way.findIndex((p) => p[0] >= t));
      const [[t0, x0], [t1, x1]] = [way[i - 1], way[i]];
      return x0 + ((x1 - x0) * (t - t0)) / (t1 - t0 || 1);
    };
    const clear = (at, half, margin) => { // a place away from the way, if there is any
      for (let i = 0; i < 24; i++) {
        const x = 0.7 + random() * (WIDE - 1.4);
        let ok = true;
        for (let t = at - half; t <= at + half; t += 0.1) if (Math.abs(wayAt(clamp(t, 0, length)) - x) < margin) ok = false;
        if (ok) return x;
      }
      return null;
    };
    const clouds = [];
    for (let t = first + 2.5; shape.storm && t < end; t += (0.7 + random() * 0.6) / shape.storm) {
      const half = 1 + random() * 0.45;
      const x = clear(t, TALL / shape.rise + 0.15, half + TOUCH + 0.5);
      if (x !== null) clouds.push({ at: t, x, half, v: shape.rise });
    }
    const beside = (at, x) => clouds.some((c) => Math.abs(c.at - at) < 0.9 && Math.abs(c.x - x) < 2);
    const count = Math.round(drops.length * shape.wrong);
    for (let i = 0; i < count; i++) {
      const at = first + 1 + random() * (end - first - 1);
      const x = clear(at, 0.2, REACH + 0.55);
      if (x !== null && !beside(at, x)) drops.push({ at, x, c: wrong[Math.floor(random() * wrong.length)], v: shape.fall * (0.85 + random() * 0.3) });
    }
    // Stars lie a little off the way: worth a detour.
    for (let i = 0; i < (intro ? 1 : Math.min(4, 1 + Math.floor(number / 6))); i++) {
      const at = first + 2 + random() * (end - first - 2);
      const x = clamp(wayAt(at) + (random() < 0.5 ? -1 : 1) * (1.2 + random()), 0.8, WIDE - 0.8);
      if (!beside(at, x)) drops.push({ at, x, c: 'star', v: shape.fall * 1.1 });
    }
    drops.sort((a, b) => a.at - b.at);
    const gusts = [];
    for (let t = first + 3; shape.wind && t < end - 2; t += 5 + random() * 5) gusts.push({ from: t, to: t + 1.6 + random() * 1.4, push: (random() < 0.5 ? -1 : 1) * shape.wind });
    const level = { number, length, right, drops, clouds, gusts, wanted: right.map(() => 0) };
    if (intro) return level;
    // What is wanted is less than what the robot brings, so every level can be done.
    const { state } = fly(level);
    level.best = state.score;
    level.wanted = right.map((_, i) => Math.max(1, Math.floor(state.got[i] * shape.part)));
    level.best = fly(level).state.score;
    return level;
  }

  const newGame = () => ({ t: 0, x: WIDE / 2, aim: WIDE / 2, hearts: HEARTS, got: [0, 0, 0, 0, 0, 0], streak: 0, score: 0, safe: 0, next: 0, taken: new Set(), over: false, full: false });
  const windAt = (level, t) => { const g = level.gusts.find((e) => t > e.from && t < e.to); return g ? g.push * Math.min(1, (t - g.from) * 2, (g.to - t) * 2) : 0; };
  const isFull = (level, state) => level.wanted.every((n, i) => state.got[i] >= n);
  const missing = (level, state) => level.wanted.reduce((sum, n, i) => sum + Math.max(0, n - state.got[i]), 0);

  /** One step of time. `events` gets what happened. */
  function step(level, state, events) {
    if (state.over) return;
    const before = state.t;
    state.t += STEP;
    state.safe = Math.max(0, state.safe - STEP);
    state.aim = clamp(state.aim + windAt(level, state.t) * STEP, EDGE, WIDE - EDGE);
    state.x += clamp(state.aim - state.x, -SPEED * STEP, SPEED * STEP);
    for (; state.next < level.drops.length && level.drops[state.next].at <= state.t; state.next++) {
      const drop = level.drops[state.next];
      if (drop.at <= before || Math.abs(drop.x - state.x) > REACH) { if (level.right.includes(drop.c)) events.push({ type: 'miss', drop }); continue; }
      state.taken.add(drop);
      const i = level.right.indexOf(drop.c);
      if (drop.c === 'star') { state.score += 50; events.push({ type: 'star', points: 50, drop }); } else if (i < 0) {
        // A wrong colour washes a right drop away, from the colour that has most.
        state.streak = 0;
        const most = level.right.reduce((a, _, k) => (state.got[k] - level.wanted[k] > state.got[a] - level.wanted[a] ? k : a), 0);
        const washed = state.got[most] > 0;
        if (washed) state.got[most]--;
        state.full = isFull(level, state);
        events.push({ type: 'wrong', drop, washed });
      } else {
        state.got[i]++;
        state.streak++;
        const points = 10 * Math.min(5, 1 + Math.floor(state.streak / 4));
        state.score += points;
        events.push({ type: 'right', points, drop, colour: i });
        if (!state.full && isFull(level, state)) { state.full = true; events.push({ type: 'full' }); }
      }
    }
    if (!state.safe) {
      const cloud = level.clouds.find((c) => Math.abs(state.t - c.at) * c.v < TALL && Math.abs(c.x - state.x) < c.half + TOUCH);
      if (cloud) {
        state.hearts--;
        state.streak = 0;
        state.safe = 1.6;
        events.push({ type: 'hit', cloud });
        if (!state.hearts) { state.over = true; events.push({ type: 'over', won: false }); return; }
      }
    }
    if (state.t >= level.length) {
      state.over = true;
      const won = isFull(level, state);
      if (won) state.score += 50 * state.hearts;
      events.push({ type: 'over', won });
    }
  }

  /** The best way through, found backwards in time over a grid of places. */
  function plan(level) {
    const [tick, cell] = [0.1, 0.2];
    const cells = Math.round((WIDE - 2 * EDGE) / cell) + 1;
    const ticks = Math.ceil(level.length / tick) + 1;
    const worth = Array.from({ length: ticks }, () => new Float32Array(cells));
    const at = (i) => EDGE + i * cell;
    for (const drop of level.drops) {
      const k = Math.round(drop.at / tick);
      const value = drop.c === 'star' ? 1.4 : level.right.includes(drop.c) ? 1 : -4;
      const reach = value < 0 ? REACH + 0.35 : REACH - 0.35;
      for (let i = 0; i < cells; i++) if (Math.abs(at(i) - drop.x) < reach) worth[k][i] += value;
    }
    for (const c of level.clouds) {
      for (let k = Math.max(0, Math.floor((c.at - TALL / c.v) / tick) - 1); k <= Math.min(ticks - 1, Math.ceil((c.at + TALL / c.v) / tick) + 1); k++) {
        for (let i = 0; i < cells; i++) if (Math.abs(at(i) - c.x) < c.half + TOUCH + 0.25) worth[k][i] -= 60;
      }
    }
    const far = 3; // cells a tick: slower than a finger
    const way = Array.from({ length: ticks }, () => new Int16Array(cells));
    let best = new Float32Array(cells);
    for (let k = ticks - 1; k >= 0; k--) {
      const now = new Float32Array(cells);
      for (let i = 0; i < cells; i++) {
        let top = -Infinity;
        for (let d = 0; d <= far; d++) for (const j of d ? [i - d, i + d] : [i]) {
          if (j < 0 || j >= cells) continue;
          const value = best[j] - d * 0.004;
          if (value > top) { top = value; way[k][i] = j; }
        }
        now[i] = top + worth[k][i];
      }
      best = now;
    }
    const path = [Math.round((WIDE / 2 - EDGE) / cell)];
    for (let k = 0; k < ticks - 1; k++) path.push(way[k][path[k]]);
    return (t) => { const k = Math.min(ticks - 2, Math.floor(t / tick)); const f = t / tick - k; return at(path[k]) * (1 - f) + at(path[k + 1]) * f; };
  }

  /** The robot flies the level. */
  function fly(level) {
    const where = plan(level);
    const state = newGame();
    const events = [];
    while (!state.over) { state.aim = where(state.t); step(level, state, events); }
    return { state, events };
  }

  return { WIDE, EDGE, STEP, HEARTS, COLOURS, createFlight, newGame, step, fly, plan, windAt, isFull, missing };
});
