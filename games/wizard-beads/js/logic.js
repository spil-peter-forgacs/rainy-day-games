/*
 * Rules of Wizard's Beads, without any drawing. Lengths are in bead widths, times in seconds.
 *
 * A dragon made of beads walks along a path. Its body is a row of beads `b`, front first:
 *   c  colour, or HEAD for the head
 *   s  place along the path
 *   k  charm: 0 none, 1 nap, 2 wind, 3 burst
 * The wizard holds one bead and swaps it with any bead he touches with his wand. The last bead
 * pushes everything it touches. After a gap opens, the part in front waits, unless both sides
 * have the same colour: then it is pulled back, which can start a chain.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 11;
  const H = 16;
  const HEAD = -1;
  const NAP = 1;
  const WIND = 2;
  const BURST = 3;
  const STEP = 1 / 60;
  const WALK = 1.6; // seconds of walking per swap when the player takes their time
  const PACE = 1.5; // seconds the robot player thinks about every swap
  const LAST = 200; // levels with their own numbers in TABLE

  /** Mulberry32: returns [number from 0 to 1, next seed]. */
  function roll(seed) {
    const next = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(next ^ (next >>> 15), 1 | next);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
  }

  function rng(seed) {
    let s = seed;
    return () => { const [value, next] = roll(s); s = next; return value; };
  }

  /* ---------- Paths ---------- */

  const spiral = () => Array.from({ length: 120 }, (_, i) => {
    const t = i / 119;
    const a = -2.2 - t * 1.42 * 2 * Math.PI;
    return [5.5 + (4.6 - 2.5 * t) * Math.cos(a), 8 + (7.1 - 2.5 * t) * Math.sin(a)];
  });
  const SHAPES = [
    { mole: [5.5, 9.2], points: [[0.3, 1.1], [10, 1.1], [10, 14.9], [1, 14.9], [1, 3.6], [7.6, 3.6], [7.6, 5.6]] },
    { mole: [5.5, 14], points: [[0.3, 1], [10, 1], [10, 3.2], [1, 3.2], [1, 5.4], [10, 5.4], [10, 7.6], [1, 7.6], [1, 9.8], [8.8, 9.8]] },
    { mole: [5.5, 8], points: spiral(), smooth: true },
    { mole: [5.5, 8.4], points: [[1, 0.4], [1, 15], [2.9, 15], [2.9, 1], [10, 1], [10, 15], [8.1, 15], [8.1, 3.4]] },
    { mole: [5.5, 8], points: [[0.3, 1], [10, 1], [10, 2.9], [1, 2.9], [1, 4.8], [10, 4.8], [10, 11.2], [1, 11.2], [1, 13.1], [10, 13.1], [10, 15], [2, 15]] },
    { mole: [5.5, 8], points: [[1, 0.4], [1, 15], [10, 15], [10, 1.1], [2.9, 1.1], [2.9, 13.1], [8.1, 13.1], [8.1, 3], [5, 3]] },
  ];
  const GRAIN = 0.05;

  /** Rounds the corners of a line and measures it, so places along it can be looked up. */
  function makePath({ points, smooth, mole }, mirror) {
    const pts = points.map(([x, y]) => [mirror ? W - x : x, y]);
    const dense = [];
    const line = (a, b) => {
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02));
      for (let i = 0; i < n; i++) dense.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
    };
    let from = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      const next = pts[i + 1];
      if (smooth || !next) { line(from, p); from = p; continue; }
      const inLength = Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const outLength = Math.hypot(next[0] - p[0], next[1] - p[1]);
      const r = Math.min(1.3, inLength / 2, outLength / 2);
      const a = [p[0] - ((p[0] - pts[i - 1][0]) / inLength) * r, p[1] - ((p[1] - pts[i - 1][1]) / inLength) * r];
      const b = [p[0] + ((next[0] - p[0]) / outLength) * r, p[1] + ((next[1] - p[1]) / outLength) * r];
      line(from, a);
      const centre = [a[0] + b[0] - p[0], a[1] + b[1] - p[1]]; // corners are square
      for (let k = 0; k < 100; k++) {
        const t = (k / 100) * (Math.PI / 2);
        dense.push([
          centre[0] + (a[0] - centre[0]) * Math.cos(t) + (b[0] - centre[0]) * Math.sin(t),
          centre[1] + (a[1] - centre[1]) * Math.cos(t) + (b[1] - centre[1]) * Math.sin(t),
        ]);
      }
      from = b;
    }
    dense.push(pts[pts.length - 1]);
    const spots = [dense[0]]; // evenly spaced
    let gone = 0;
    for (let i = 1; i < dense.length; i++) {
      const [ax, ay] = dense[i - 1];
      const [bx, by] = dense[i];
      const length = Math.hypot(bx - ax, by - ay);
      while (length && gone + length >= spots.length * GRAIN) {
        const t = (spots.length * GRAIN - gone) / length;
        spots.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
      }
      gone += length;
    }
    return { spots, length: (spots.length - 1) * GRAIN, mole: { x: mirror ? W - mole[0] : mole[0], y: mole[1] } };
  }

  /** Point and direction at a place along the path: [x, y, dx, dy]. */
  function at(path, s) {
    const { spots } = path;
    const i = Math.max(0, Math.min(spots.length - 2, Math.floor(s / GRAIN)));
    const [ax, ay] = spots[i];
    const [bx, by] = spots[i + 1];
    const t = s / GRAIN - i;
    const dx = (bx - ax) / GRAIN;
    const dy = (by - ay) / GRAIN;
    return [ax + (bx - ax) * t, ay + (by - ay) * t, dx, dy];
  }

  /* ---------- Levels ---------- */

  // Walking speed in hundredths, and swaps the robot needs, for levels 1 to LAST.
  const TABLE = ('27:2 28:3 28:4 28:2 29:3 29:3 29:4 30:3 30:2 30:3 25:3 31:5 31:3 32:3 32:19 26:6 33:4 33:7 34:6 34:5 27:15 ' +
    '35:18 35:7 35:9 36:11 29:22 36:21 37:8 37:18 37:12 30:15 38:24 38:9 39:10 39:15 32:5 40:20 40:19 40:13 41:21 ' +
    '33:11 42:27 42:23 42:18 43:22 34:7 43:16 44:13 44:26 44:20 36:16 45:15 45:36 46:22 46:18 37:25 47:8 47:31 ' +
    '47:27 48:31 38:12 48:19 49:15 49:38 49:24 40:20 50:10 50:14 51:10 51:31 41:30 52:34 52:13 53:23 53:12 43:19 ' +
    '54:22 54:32 54:12 55:11 44:15 55:25 56:29 56:23 56:22 45:25 57:14 57:40 58:28 58:28 47:26 59:21 59:20 59:27 ' +
    '60:38 48:32 61:26 61:16 61:9 62:32 50:23 62:20 63:14 63:15 63:10 51:27 64:35 64:39 65:16 65:18 52:20 65:21 ' +
    '65:24 65:21 65:14 52:25 65:15 65:28 65:24 65:16 52:20 65:12 65:7 65:23 65:21 52:28 65:22 65:15 65:16 65:19 ' +
    '52:20 65:29 65:26 65:17 65:9 52:29 65:18 65:28 65:17 65:16 52:19 65:15 65:16 65:29 65:18 52:16 65:7 65:32 ' +
    '65:24 65:18 52:13 65:14 65:11 65:18 65:24 52:26 65:18 65:13 65:13 65:16 52:35 65:33 65:14 65:9 65:9 52:15 ' +
    '65:14 65:26 65:11 65:8 52:18 65:23 65:16 65:18 65:16 52:24 65:11 65:15 65:17 65:32 52:12 65:16 65:11 65:27 ' +
    '65:29 52:28 65:15 65:22 65:12 65:25 52:13 65:28 65:15 65:18 65:20 52:21 65:17 65:29 65:21 65:15').split(' ').map((s) => s.split(':').map(Number));

  /** After LAST the garden repeats levels 101 to 200. */
  const same = (number) => (number > LAST ? 101 + ((number - LAST - 1) % 100) : number);

  const paths = new Map();
  /** Everything about a level, for a given walking speed. */
  function makeLevel(number, speed) {
    const n = same(number);
    const random = rng(n * 5077 + 29);
    const shape = (n - 1) % SHAPES.length;
    const mirror = Math.floor((n - 1) / SHAPES.length) % 2 === 1;
    const key = `${shape}${mirror}`;
    if (!paths.has(key)) paths.set(key, makePath(SHAPES[shape], mirror));
    const path = paths.get(key);
    const colors = n < 5 ? 3 : n < 22 ? 4 : n < 70 ? 5 : 6;
    const size = Math.round(Math.min(18 + n * 0.55, path.length * 0.78, 58));
    const pool = [0, 1, 2, 3, 4, 5];
    for (let i = 5; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const row = [];
    for (let i = 0; i < size; i++) {
      const [a, b] = [row[i - 1], row[i - 2]];
      let c = random() < 0.42 && a !== undefined ? a : pool[Math.floor(random() * colors)];
      while (c === a && c === b) c = pool[Math.floor(random() * colors)];
      row.push(c);
    }
    const charms = new Array(size).fill(0);
    if (n >= 4) {
      for (let i = 6 + Math.floor(random() * 6); i < size - 2; i += 10 + Math.floor(random() * 9)) charms[i] = 1 + Math.floor(random() * 3);
    }
    const b = [{ c: HEAD, s: 0.5, k: 0 }].concat(row.map((c, i) => ({ c, s: -0.5 - i, k: charms[i] })));
    const start = { b, hold: 0, swaps: 0, chain: 0, nap: 0, wind: 0, walk: 0, coming: true, won: false, lost: false };
    // The bead in hand makes some colour rarer or commoner, never a colour of its own.
    start.hold = row[Math.floor(random() * row.length)];
    repaint(start);
    const alike = (i) => i > 0 && i < b.length - 2 && b[i].c === b[i + 1].c && b[i].c === b[i + 2].c;
    const others = [...new Set(row)];
    for (let i = 1; i < b.length - 2; i++) { // the new colour may have made three alike
      if (!alike(i)) continue;
      const { c } = b[i];
      b[i + 1].c = others.find((d) => d !== c && b.some((ball) => ball.c === d));
    }
    return { number, path, speed, start };
  }

  function createLevel(number) {
    const [speed, target] = TABLE[same(number) - 1];
    return Object.assign(makeLevel(number, speed / 100), { target });
  }

  const copy = (state) => ({ ...state, b: state.b.map((ball) => ({ ...ball })) });

  /* ---------- Playing ---------- */

  /** A colour with only one or two beads left could never go away, so they take on another one. */
  function repaint(state) {
    const count = new Map([[state.hold, 1]]);
    for (const { c } of state.b) if (c !== HEAD) count.set(c, (count.get(c) || 0) + 1);
    const painted = [];
    for (const [c, n] of [...count].sort((p, q) => p[1] - q[1])) {
      if (n > 2 || count.size < 2) continue;
      const [to] = [...count].filter(([d]) => d !== c).sort((p, q) => p[1] - q[1])[0];
      if (state.hold === c) state.hold = to;
      for (const ball of state.b) if (ball.c === c) { ball.c = to; painted.push(ball.s); }
      count.set(to, count.get(to) + n);
      count.delete(c);
    }
    return painted;
  }

  /** Swaps the bead in hand with body bead i. Returns false when that is not possible. */
  function swap(level, state, i, events) {
    const ball = state.b[i];
    if (!ball || ball.c === HEAD || ball.c === state.hold || ball.s < 0.4 || state.won || state.lost) return false;
    [ball.c, state.hold] = [state.hold, ball.c];
    state.swaps++;
    state.chain = 0;
    state.walk = Math.min(state.walk, WALK) + WALK;
    popAt(level, state, i, events);
    return true;
  }

  const touches = (a, b) => a.s - b.s <= 1.03;

  /** Whether nothing is being pulled back, so the next swap can be judged. */
  const settled = ({ b, coming }) => !coming && b.every((ball, i) => i === b.length - 1 || touches(ball, b[i + 1]) || (i > 0 && ball.c !== b[i + 1].c));

  /** The bead nearest to a point, or -1. */
  function beadAt(level, state, x, y, reach = 0.95) {
    let best = -1;
    let near = reach;
    state.b.forEach(({ s, c }, i) => {
      if (c === HEAD || s < 0.4) return;
      const [u, v] = at(level.path, s);
      const d = Math.hypot(x - u, y - v);
      if (d < near) { near = d; best = i; }
    });
    return best;
  }

  /** First and last ball of the touching row of one colour around ball i. */
  function group(b, i) {
    let from = i;
    let to = i;
    while (from > 0 && b[from - 1].c === b[i].c && touches(b[from - 1], b[from])) from--;
    while (to < b.length - 1 && b[to + 1].c === b[i].c && touches(b[to], b[to + 1])) to++;
    return [from, to];
  }

  function popAt(level, state, i, events) {
    const { b } = state;
    if (b[i].c === HEAD) return false;
    const [from, to] = group(b, i);
    if (to - from < 2) return false;
    const gone = new Set();
    for (let k = from; k <= to; k++) gone.add(k);
    for (const k of gone) { // a Set also visits what is added on the way, so bursts can set off bursts
      const charm = b[k].k;
      if (charm === NAP) state.nap = 4;
      if (charm === WIND) state.wind = 1.8;
      if (charm === BURST) {
        const [x, y] = at(level.path, b[k].s);
        b.forEach((ball, j) => {
          if (ball.c === HEAD || ball.s < 0) return;
          const [bx, by] = at(level.path, ball.s);
          if (Math.hypot(bx - x, by - y) < 2.3) gone.add(j);
        });
      }
    }
    state.chain++;
    events.push({
      type: 'pop',
      chain: state.chain,
      balls: [...gone].map((k) => {
        const [x, y] = at(level.path, b[k].s);
        return { x, y, c: b[k].c, k: b[k].k };
      }),
    });
    state.b = b.filter((_, k) => !gone.has(k));
    if (state.b.length <= 3) { // the last one or two fall off by themselves
      state.b.length = 1;
      state.won = true;
      events.push({ type: 'won' });
      return true;
    }
    const painted = repaint(state);
    if (painted.length) {
      events.push({ type: 'painted', places: painted });
      // New colours may have made a group by themselves.
      for (let k = 1; k < state.b.length; k++) if (popAt(level, state, k, events)) break;
    }
    return true;
  }

  /** Moves everything on by one STEP. With `calm` the dragon only walks after a swap. */
  function step(level, state, events, calm) {
    if (state.won || state.lost) return;
    const dt = STEP;
    const { path } = level;

    const { b } = state;
    const head = b[0];
    let speed = level.speed;
    if (state.coming) {
      speed = 9;
      if (head.s > path.length * 0.3) state.coming = false;
    } else {
      if (head.s > path.length * 0.85) speed *= 0.6; // one last chance
      if (calm) { if (state.walk > 0) state.walk -= dt; else if (b.some(({ s, c }) => s >= 0.4 && c !== HEAD && c !== state.hold)) speed = 0; }
      if (state.nap > 0) { state.nap -= dt; speed = 0; }
      if (state.wind > 0) { state.wind -= dt; speed = -2.6; }
      if (b[1].s < 3) speed = Math.max(speed, 3); // always leave something to swap
    }
    if (speed < 0) for (const ball of b) ball.s += speed * dt;
    else b[b.length - 1].s += speed * dt;

    // Parts in front of a gap are pulled back when the colours match. The head always follows.
    for (let i = b.length - 2; i >= 0; i--) {
      if (touches(b[i], b[i + 1])) continue;
      if (i > 0 && b[i].c !== b[i + 1].c) continue;
      let front = i;
      while (front > 0 && touches(b[front - 1], b[front])) front--;
      const pull = Math.min(11 * dt, b[i].s - b[i + 1].s - 1);
      for (let k = front; k <= i; k++) b[k].s -= pull;
      if (touches(b[i], b[i + 1]) && b[i].c === b[i + 1].c) {
        events.push({ type: 'click' });
        if (popAt(level, state, i, events)) return;
      }
      i = front;
    }
    for (let i = b.length - 2; i >= 0; i--) b[i].s = Math.max(b[i].s, b[i + 1].s + 1);

    // Whatever brought them together, three alike never stay.
    for (let i = 2; i < state.b.length && !state.won; i++) if (state.b[i].c === state.b[i - 1].c && popAt(level, state, i, events)) break;
    if (!state.won && state.b[0].s >= path.length - 0.7) { state.lost = true; events.push({ type: 'lost' }); }
  }

  /* ---------- Robot player, also used for hints ---------- */

  /** What a swap does to a row of colours: { row, hold, popped }. Gaps are left out of account. */
  function imagine(row, hold, i) {
    const next = row.slice();
    next[i] = hold;
    const result = { row: next, hold: row[i], popped: 0 };
    let [from, to] = [i, i];
    while (from > 0 && next[from - 1] === hold) from--;
    while (to < next.length - 1 && next[to + 1] === hold) to++;
    while (to - from >= 2) {
      result.popped += to - from + 1;
      next.splice(from, to - from + 1);
      // What comes together may go as well.
      if (from === 0 || from >= next.length || next[from - 1] !== next[from]) break;
      const color = next[from];
      to = from;
      while (from > 0 && next[from - 1] === color) from--;
      while (to < next.length - 1 && next[to + 1] === color) to++;
    }
    return result;
  }

  /** Pairs, and beads of one colour with one other between them, are nearly a group. */
  function promise(row, hold) {
    let value = 0;
    for (let i = 1; i < row.length; i++) {
      if (row[i] === row[i - 1]) value += row[i] === hold ? 2.6 : 2;
      else if (i > 1 && row[i] === row[i - 2]) value += row[i] === hold ? 1.4 : 1;
    }
    return value;
  }

  /** Best bead to swap with, thinking a few swaps ahead. Returns its number or -1. */
  function bestSwap(level, state) {
    const all = state.b.slice(1);
    const seen = all.filter(({ s }) => s >= 0.4).length;
    const row = all.map(({ c }) => c);
    let beam = [{ row, hold: state.hold, value: 0, first: -1, seen }];
    let best = null;
    for (let depth = 0; depth < 3; depth++) {
      const next = [];
      for (const from of beam) {
        for (let i = 0; i < from.seen; i++) {
          if (from.row[i] === from.hold) continue;
          const { row: after, hold, popped } = imagine(from.row, from.hold, i);
          let value = from.value + popped * [6, 4.6, 3.4][depth];
          if (popped && !depth) { value += 1 - i / row.length; for (const k of [i - 1, i, i + 1]) if (all[k] && all[k].k) value += 3; }
          next.push({ row: after, hold, value, first: depth ? from.first : i, seen: from.seen - popped, total: value + promise(after, hold) });
        }
      }
      if (!next.length) break;
      next.sort((a, b) => b.total - a.total);
      beam = next.slice(0, 7);
      if (!best || beam[0].total > best.total + 0.01) [best] = beam;
    }
    return best ? best.first + 1 : -1;
  }

  /** Plays a whole level at a human pace. Returns the end state. */
  function robot(level, calm = false) {
    const state = copy(level.start);
    let think = PACE;
    for (let i = 0; i < 900 / STEP && !state.won && !state.lost && state.swaps < 300; i++) {
      step(level, state, [], calm);
      if (state.coming) continue;
      think -= STEP;
      if (think > 0 || !settled(state)) continue;
      const bead = bestSwap(level, state);
      think = PACE;
      if (bead > 0) swap(level, state, bead, []);
    }
    return state;
  }

  return { W, H, HEAD, NAP, WIND, BURST, STEP, LAST, at, makeLevel, createLevel, copy, swap, beadAt, step, settled, bestSwap, robot };
});
