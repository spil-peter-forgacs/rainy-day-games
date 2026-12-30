/*
 * Rules of Cabbage Patrol, without any drawing. Lengths are in ball widths, times in seconds.
 *
 * A caterpillar walks along a path. Its body is a row of balls `b`, front first:
 *   c  colour, or HEAD for the head
 *   s  place along the path
 *   w  how far it has squeezed in, 0 to 1
 *   k  charm: 0 none, 1 nap, 2 wind, 3 burst
 * The last ball pushes everything it touches. After a gap opens, the part in front waits,
 * unless both sides have the same colour: then it is pulled back, which can start a chain.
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
  const BERRY_SPEED = 25;
  const REACH = 0.94; // a berry this close to a ball has hit it
  const WALK = 1.4; // seconds of walking per shot when the player takes their time
  const PACE = 1.25; // seconds the robot player thinks about every shot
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

  // Walking speed in hundredths, and berries the robot needs, for levels 1 to LAST.
  const TABLE = ('28:6 29:12 29:9 30:10 30:13 30:8 31:14 31:5 31:8 32:25 26:13 33:14 33:12 33:19 34:24 27:20 34:11 35:14 '
    + '35:19 36:11 29:26 36:25 37:29 37:14 38:24 22:35 38:17 39:25 39:27 39:35 32:39 40:43 41:28 41:37 41:32 '
    + '33:30 42:25 42:35 43:30 43:35 35:41 44:30 44:36 43:39 45:29 36:57 46:44 46:38 47:51 36:44 38:41 48:34 '
    + '48:50 49:45 49:34 40:32 50:24 50:49 51:42 51:54 41:47 52:34 52:35 52:45 53:50 43:41 54:29 54:34 54:29 '
    + '55:43 44:54 55:49 56:26 56:21 57:34 46:57 57:59 58:43 58:46 33:58 47:32 59:43 60:55 60:57 60:36 27:61 '
    + '61:27 62:45 62:34 62:65 50:32 59:38 64:13 64:48 64:36 52:56 65:37 42:48 66:23 66:36 53:47 67:55 67:32 '
    + '51:30 68:24 55:43 69:52 69:54 70:30 70:28 56:36 70:40 70:37 70:43 70:32 50:42 70:20 70:42 70:43 70:45 '
    + '56:47 62:36 70:36 70:37 70:37 56:43 70:31 43:49 70:29 70:40 56:59 70:44 70:36 30:57 70:20 56:61 70:43 '
    + '70:49 70:27 62:37 56:24 70:29 70:47 70:41 70:31 50:45 70:32 52:48 70:43 70:50 56:35 43:38 70:16 70:43 '
    + '70:41 56:42 70:26 62:29 70:26 62:61 56:46 70:55 70:30 62:31 70:24 56:40 52:55 70:41 62:42 70:28 56:26 '
    + '62:44 70:57 70:47 70:33 50:42 70:31 70:53 70:43 70:40 56:39 70:37 70:24 70:32 70:42 56:52 70:34 62:28 '
    + '62:47 70:44 56:53 70:42 70:37 52:29 70:27 56:39 62:45 70:51 70:30 52:30').split(' ').map((s) => s.split(':').map(Number));

  /** After LAST the garden repeats levels 101 to 200. */
  const same = (number) => (number > LAST ? 101 + ((number - LAST - 1) % 100) : number);

  const paths = new Map();
  /** Everything about a level, for a given walking speed. */
  function makeLevel(number, speed) {
    const n = same(number);
    const random = rng(n * 6151 + 17);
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
    const b = [{ c: HEAD, s: 0.5, w: 1, k: 0 }].concat(row.map((c, i) => ({ c, s: -0.5 - i, w: 1, k: charms[i] })));
    const start = {
      b, fly: null, now: 0, next: 0, seed: n * 911 + 5, shots: 0, chain: 0,
      nap: 0, wind: 0, walk: 0, coming: true, won: false, lost: false,
    };
    start.now = draw(start);
    start.next = draw(start);
    return { number, path, speed, start };
  }

  function createLevel(number) {
    const [speed, target] = TABLE[same(number) - 1];
    return Object.assign(makeLevel(number, speed / 100), { target });
  }

  const copy = (state) => ({ ...state, fly: state.fly && { ...state.fly }, b: state.b.map((ball) => ({ ...ball })) });

  /* ---------- Playing ---------- */

  /** Next berry: a colour the caterpillar still has. */
  function draw(state) {
    const present = [...new Set(state.b.map((ball) => ball.c))].filter((c) => c !== HEAD).sort();
    if (!present.length) return 0;
    const [value, seed] = roll(state.seed);
    state.seed = seed;
    return present[Math.floor(value * present.length)];
  }

  function swap(state) {
    [state.now, state.next] = [state.next, state.now];
  }

  /** Spits the berry in hand. Angle 0 is up, growing clockwise. Returns false if one is still flying. */
  function shoot(level, state, angle) {
    if (state.fly || state.won || state.lost) return false;
    const { x, y } = level.path.mole;
    state.fly = { x, y, dx: Math.sin(angle), dy: -Math.cos(angle), c: state.now };
    state.now = state.next;
    state.next = draw(state);
    state.shots++;
    state.walk = Math.min(state.walk, WALK) + WALK;
    return true;
  }

  const room = (a, b) => (a.w + b.w) / 2;
  const touches = (a, b) => a.s - b.s <= room(a, b) + 0.03;

  /** Whether nothing is flying, squeezing in or being pulled back, so the next shot can be judged. */
  const settled = ({ b, fly, coming }) => !fly && !coming && b.every((ball, i) => ball.w >= 1
    && (i === b.length - 1 || touches(ball, b[i + 1]) || (i > 0 && ball.c !== b[i + 1].c)));

  /** First ball met on a straight line: { i, front, t } or null. */
  function meet(level, state, x, y, dx, dy, limit) {
    let found = null;
    for (let i = 0; i < state.b.length; i++) {
      const { s } = state.b[i];
      if (s < 0.4) break;
      const [bx, by, tx, ty] = at(level.path, s);
      const along = (bx - x) * dx + (by - y) * dy;
      if (along < 0) continue;
      const off = (bx - x) ** 2 + (by - y) ** 2 - along * along;
      if (off > REACH * REACH) continue;
      const t = Math.max(0, along - Math.sqrt(REACH * REACH - off));
      if (t > limit || (found && found.t <= t)) continue;
      const side = (x + dx * t - bx) * tx + (y + dy * t - by) * ty;
      found = { i, front: side > 0 && i > 0, t };
    }
    return found;
  }

  /** Where a shot would go if nothing moved: the end point, and what it hits. */
  function trace(level, state, angle) {
    const { x, y } = level.path.mole;
    const [dx, dy] = [Math.sin(angle), -Math.cos(angle)];
    const hit = meet(level, state, x, y, dx, dy, 40);
    const edge = Math.min(dx > 0 ? (W - x) / dx : dx < 0 ? -x / dx : 99, dy > 0 ? (H - y) / dy : dy < 0 ? -y / dy : 99);
    const t = hit ? hit.t : edge;
    return { x: x + dx * t, y: y + dy * t, hit, index: hit ? hit.i + (hit.front ? 0 : 1) : -1 };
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
    // Berries of a colour that is gone would be useless.
    const left = new Set(state.b.map((ball) => ball.c));
    if (!left.has(state.now)) state.now = draw(state);
    if (!left.has(state.next)) state.next = draw(state);
    if (state.b.length === 1) { state.won = true; state.fly = null; events.push({ type: 'won' }); }
    return true;
  }

  function land(state, hit, events) {
    const { b, fly } = state;
    const index = hit.i + (hit.front ? 0 : 1);
    const s = b[hit.i].s + (hit.front ? 0.5 : -0.5) * b[hit.i].w;
    b.splice(index, 0, { c: fly.c, s, w: 0, k: 0, x: fly.x, y: fly.y });
    state.fly = null;
    state.chain = 0;
    events.push({ type: 'land' });
  }

  /** Moves everything on by one STEP. With `calm` the caterpillar only walks after a shot. */
  function step(level, state, events, calm) {
    if (state.won || state.lost) return;
    const dt = STEP;
    const { path } = level;

    if (state.fly) {
      const f = state.fly;
      const hit = meet(level, state, f.x, f.y, f.dx, f.dy, BERRY_SPEED * dt);
      const t = hit ? hit.t : BERRY_SPEED * dt;
      f.x += f.dx * t;
      f.y += f.dy * t;
      if (hit) land(state, hit, events);
      else if (f.x < -1 || f.x > W + 1 || f.y < -1 || f.y > H + 1) { state.fly = null; events.push({ type: 'miss' }); }
    }

    const { b } = state;
    const head = b[0];
    // Berries that landed squeeze in; once they fit, they can complete a group.
    let fitted = null;
    for (const ball of b) {
      if (ball.w >= 1) continue;
      ball.w = Math.min(1, ball.w + dt * 8);
      if (ball.w >= 1) { delete ball.x; delete ball.y; fitted = ball; }
    }

    let speed = level.speed;
    if (state.coming) {
      speed = 9;
      if (head.s > path.length * 0.3) state.coming = false;
    } else {
      if (head.s > path.length * 0.85) speed *= 0.6; // one last chance
      if (calm) { if (state.walk > 0) state.walk -= dt; else speed = 0; }
      if (state.nap > 0) { state.nap -= dt; speed = 0; }
      if (state.wind > 0) { state.wind -= dt; speed = -2.6; }
      if (b[1].s < 3) speed = Math.max(speed, 3); // always leave something to shoot at
    }
    if (speed < 0) for (const ball of b) ball.s += speed * dt;
    else b[b.length - 1].s += speed * dt;

    // Parts in front of a gap are pulled back when the colours match. The head always follows.
    for (let i = b.length - 2; i >= 0; i--) {
      if (touches(b[i], b[i + 1])) continue;
      if (i > 0 && b[i].c !== b[i + 1].c) continue;
      let front = i;
      while (front > 0 && touches(b[front - 1], b[front])) front--;
      const pull = Math.min(11 * dt, b[i].s - b[i + 1].s - room(b[i], b[i + 1]));
      for (let k = front; k <= i; k++) b[k].s -= pull;
      if (touches(b[i], b[i + 1]) && b[i].c === b[i + 1].c) {
        events.push({ type: 'click' });
        if (popAt(level, state, i, events)) return;
      }
      i = front;
    }
    for (let i = b.length - 2; i >= 0; i--) b[i].s = Math.max(b[i].s, b[i + 1].s + room(b[i], b[i + 1]));

    if (fitted) popAt(level, state, b.indexOf(fitted), events);
    if (!state.won && state.b[0].s >= path.length - 0.7) { state.lost = true; events.push({ type: 'lost' }); }
  }

  /* ---------- Robot player, also used for hints ---------- */

  /** What putting colour c in front of ball `index` is worth. */
  function worth(state, index, c) {
    const { b } = state;
    const joined = index < b.length && touches(b[index - 1], b[index]);
    let from = index;
    let to = index - 1;
    while (from > 1 && b[from - 1].c === c && (from === index || touches(b[from - 1], b[from]))) from--;
    while (to < b.length - 1 && b[to + 1].c === c && (to === index - 1 ? joined || from === index : touches(b[to], b[to + 1]))) to++;
    const size = to - from + 2;
    const urgent = 3 * (1 - index / b.length);
    if (size < 3) return (size === 2 ? 4 : 0) - (joined && size === 1 && b[index - 1].c === b[index].c ? 3 : 0) + urgent * 0.2;
    let value = 10 + size * 2 + urgent;
    for (let k = from; k <= to; k++) if (b[k].k) value += 5;
    // What the pull will join next.
    let i = from - 1;
    let j = to + 1;
    while (i > 0 && j < b.length && b[i].c === b[j].c) {
      const color = b[i].c;
      let n = 0;
      while (i > 0 && b[i].c === color) { n++; i--; }
      while (j < b.length && b[j].c === color) { n++; j++; }
      if (n < 3) { value += 2; break; }
      value += 12 + n * 2;
    }
    return value;
  }

  const AIMS = 420;
  /** Best shot from here: { angle, swap }, or null when nothing can be hit. */
  function bestShot(level, state) {
    const options = [];
    let run = null;
    for (let k = 0; k <= AIMS; k++) {
      const { index } = k < AIMS ? trace(level, state, (k / AIMS) * 2 * Math.PI) : { index: -2 };
      if (run && run.index === index) { run.to = k; continue; }
      if (run && run.index > 0) options.push(run);
      run = { index, from: k, to: k };
    }
    let best = null;
    for (const { index, from, to } of options) {
      for (const other of state.now === state.next ? [false] : [false, true]) {
        const value = worth(state, index, other ? state.next : state.now) - (other ? 0.5 : 0) - (to - from < 3 ? 4 : 0);
        if (!best || value > best.value) best = { value, angle: ((from + to) / 2 / AIMS) * 2 * Math.PI, swap: other };
      }
    }
    return best;
  }

  /** Plays a whole level at a human pace. Returns the end state. */
  function robot(level, calm = false) {
    const state = copy(level.start);
    let think = PACE;
    while (!state.won && !state.lost && state.shots < 300) {
      step(level, state, [], calm);
      if (state.coming || state.fly) continue;
      think -= STEP;
      if (think > 0) continue;
      const shot = bestShot(level, state);
      think = PACE;
      if (!shot) continue;
      if (shot.swap) swap(state);
      shoot(level, state, shot.angle);
    }
    return state;
  }

  return { W, H, HEAD, NAP, WIND, BURST, STEP, LAST, at, makeLevel, createLevel, copy, swap, shoot, trace, step, settled, bestShot, robot };
});
