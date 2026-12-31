/*
 * The rules of the 3D golf course, without any drawing: rolling over hills, bouncing, water, sand, and a computer that
 * finds shots. Like Garden Golf, but the lawn is as large as it likes and has a height everywhere.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./holes.js'));
  else root.Logic = factory(root.HOLES);
})(typeof self !== 'undefined' ? self : this, function (HOLES) {
  'use strict';

  const PULL = 9; // how strongly slopes pull
  const STEP = 1 / 200;
  const BALL = 0.2;
  const CUP = 0.36;
  const FAST = 7.2; // a faster ball rolls over the cup
  const MOST = 14; // speed of the hardest shot
  const [MILL, DOOR] = [1.2, 0.56]; // half the width of a mill and of its door
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /** After the 18 holes the same ones come mirrored. */
  function createLevel(number) {
    const hole = HOLES[(number - 1) % HOLES.length];
    const mirror = Math.floor((number - 1) / HOLES.length) % 2 === 1;
    const xs = hole.edge.filter((_, i) => i % 2 === 0);
    const [W, H] = [Math.min(...xs) + Math.max(...xs), Math.max(...hole.edge.filter((_, i) => i % 2)) + 1.2];
    const X = (x) => (mirror ? W - x : x);
    const line = (flat) => flat.map((v, i) => (i % 2 ? v : X(v)));
    const pairs = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
    const spots = (list = []) => list.map(([x, ...rest]) => [X(x), ...rest]);
    const level = {
      number, name: hole.name, w: W, h: H, par: hole.par || 0, tee: [X(hole.tee[0]), hole.tee[1]], cup: [X(hole.cup[0]), hole.cup[1]],
      edge: pairs(line(hole.edge)), blocks: (hole.blocks || []).map((b) => pairs(line(b))), walls: (hole.walls || []).map(line),
      rocks: spots(hole.rocks), mushrooms: spots(hole.mushrooms), sand: spots(hole.sand), water: spots(hole.water),
      hills: spots(hole.hills), ramps: (hole.ramps || []).map(([way, a, b, high]) => (way || !mirror ? [way, a, b, high] : [0, W - b, W - a, -high])),
      mills: (hole.mills || []).map(([x, y, n, turn]) => [X(x), y, n, mirror ? -turn : turn]),
      gates: (hole.gates || []).map(([a, b, c, d, wx, wy, time]) => [X(a), b, X(c), d, mirror ? -wx : wx, wy, time]),
      moles: (hole.moles || []).map(line),
    };
    const round = (points) => points.map((p, i) => [...p, ...points[(i + 1) % points.length]]);
    level.lines = [...round(level.edge), ...level.blocks.flatMap(round), ...level.walls, ...level.mills.flatMap(([x, y]) => [-1, 1].flatMap((k) => round([[x + k * MILL, y - 0.55], [x + k * DOOR, y - 0.55], [x + k * DOOR, y + 0.55], [x + k * MILL, y + 0.55]])))];
    level.lively = level.mills.length + level.gates.length > 0;
    return level;
  }

  /** How high the lawn lies. */
  function height(level, x, y) {
    let sum = 0;
    for (const [cx, cy, r, high] of level.hills) { const d = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r); if (d < 1) sum += high * (1 - d) ** 2; }
    for (const [way, a, b, high] of level.ramps) { const k = clamp(((way ? y : x) - a) / (b - a), 0, 1); sum += high * k * k * (3 - 2 * k); }
    return sum;
  }
  function slope(level, x, y) {
    if (!level.hills.length && !level.ramps.length) return [0, 0];
    const e = 0.02;
    return [(height(level, x + e, y) - height(level, x - e, y)) / (2 * e), (height(level, x, y + e) - height(level, x, y - e)) / (2 * e)];
  }

  const newGame = (level) => ({ x: level.tee[0], y: level.tee[1], vx: 0, vy: 0, t: 0, rolling: false, hits: 0, from: level.tee.slice(), mole: -1, over: false });

  const inside = ([cx, cy, rx, ry, square], x, y) => (square ? Math.abs(x - cx) < rx && Math.abs(y - cy) < ry : ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1);
  /** Is a sail in front of the door? Sails turn upright, angle 0 hangs down. */
  const shut = ([, , n, turn], t) => { const part = (((t * turn) % (1 / n)) + 1 / n) % (1 / n); return Math.min(part, 1 / n - part) < 0.055; };
  /** The lines that are there only now: sails in front of doors, and gates. */
  function moving(level, t) {
    const list = [];
    for (const mill of level.mills) if (shut(mill, t)) list.push([mill[0] - DOOR, mill[1] + 0.68, mill[0] + DOOR, mill[1] + 0.68]);
    for (const [a, b, c, d, wx, wy, time] of level.gates) { const k = (1 - Math.cos((t / time) * Math.PI * 2)) / 2; list.push([a + wx * k, b + wy * k, c + wx * k, d + wy * k]); }
    return list;
  }

  function shoot(state, angle, power) {
    state.from = [state.x, state.y];
    state.vx = Math.cos(angle) * power * MOST;
    state.vy = Math.sin(angle) * power * MOST;
    state.rolling = true;
    state.hits++;
    state.ticks = 0;
    state.was = [state.x + 9, state.y];
  }

  /** One step of time. `events` gets what happened. */
  function step(level, s, events) {
    s.t += STEP;
    if (!s.rolling || s.over) return;
    const [ax, ay] = slope(level, s.x, s.y).map((v) => -v * PULL);
    const speed = Math.hypot(s.vx, s.vy);
    const sandy = level.sand.some((z) => inside(z, s.x, s.y));
    const brake = ((sandy ? 13 : 2.3) + speed * (sandy ? 1.2 : 0.38)) * STEP;
    const k = speed > brake ? (speed - brake) / speed : 0;
    s.vx = s.vx * k + ax * STEP;
    s.vy = s.vy * k + ay * STEP;
    s.x += s.vx * STEP;
    s.y += s.vy * STEP;

    const bounce = (px, py, r, spring, kind) => {
      const dx = s.x - px;
      const dy = s.y - py;
      const far = Math.hypot(dx, dy);
      if (far >= r || far === 0) return;
      const [nx, ny] = [dx / far, dy / far];
      s.x = px + nx * r;
      s.y = py + ny * r;
      const along = s.vx * nx + s.vy * ny;
      if (along < 0) { s.vx -= (1 + spring) * along * nx; s.vy -= (1 + spring) * along * ny; if (along < -0.5) events.push({ type: kind, speed: -along }); }
      if (kind === 'mushroom') { const out = s.vx * nx + s.vy * ny; if (out < 5) { s.vx += (5 - out) * nx; s.vy += (5 - out) * ny; } }
    };
    const near = ([ax2, ay2, bx, by]) => { const [dx, dy] = [bx - ax2, by - ay2]; const f = clamp(((s.x - ax2) * dx + (s.y - ay2) * dy) / (dx * dx + dy * dy), 0, 1); return [ax2 + dx * f, ay2 + dy * f]; };
    for (const line of level.lines) { const [px, py] = near(line); bounce(px, py, BALL + 0.09, 0.72, 'wall'); }
    if (level.lively) for (const line of moving(level, s.t)) {
      const [px, py] = near(line);
      bounce(px, py, BALL + 0.12, 0.6, 'sail');
    }
    for (const [x, y, r] of level.rocks) bounce(x, y, r + BALL, 0.72, 'wall');
    for (const [x, y, r] of level.mushrooms) bounce(x, y, r + BALL, 0.95, 'mushroom');

    const ends = level.moles.flatMap(([a, b, c, d]) => [[a, b, c, d], [c, d, a, b]]);
    const at = ends.findIndex(([a, b]) => Math.hypot(s.x - a, s.y - b) < 0.34);
    if (at < 0) { if (s.mole >= 0 && Math.hypot(s.x - ends[s.mole][0], s.y - ends[s.mole][1]) > 0.75) s.mole = -1; } else if (s.mole !== at) {
      events.push({ type: 'mole', x: s.x, y: s.y });
      [s.x, s.y] = [ends[at][2], ends[at][3]];
      s.mole = at ^ 1;
      const v = Math.hypot(s.vx, s.vy);
      if (v < 2.6) { const f = 2.6 / (v || 1); s.vx = v ? s.vx * f : 0; s.vy = v ? s.vy * f : -2.6; } // the mole always throws it out
    }
    if (level.water.some((z) => inside(z, s.x, s.y))) {
      events.push({ type: 'splash', x: s.x, y: s.y });
      [s.x, s.y] = s.from;
      s.vx = s.vy = 0;
      s.rolling = false;
      s.hits++;
      s.mole = -1;
      return;
    }
    const [dx, dy] = [level.cup[0] - s.x, level.cup[1] - s.y];
    const far = Math.hypot(dx, dy);
    const v = Math.hypot(s.vx, s.vy);
    if (far < CUP && v < FAST) { s.over = true; s.rolling = false; events.push({ type: 'in' }); return; }
    // Pressed against a beam by a slope it would tremble for ever: look twice a second whether it still gets on.
    if (++s.ticks % 100 === 0) {
      if (Math.hypot(s.x - s.was[0], s.y - s.was[1]) < 0.03) { s.vx = s.vy = 0; s.rolling = false; events.push({ type: 'still' }); return; }
      s.was = [s.x, s.y];
    }
    if (v < 0.09 && Math.hypot(ax, ay) < 2.4) { s.vx = s.vy = 0; s.rolling = false; events.push({ type: 'still' }); }
  }

  /** Where a shot ends: { x, y, over, wet, t }. */
  function roll(level, state, angle, power) {
    const s = { ...state };
    shoot(s, angle, power);
    const events = [];
    const until = s.t + 16;
    while (s.rolling && s.t < until) step(level, s, events);
    return { ...s, wet: events.some((e) => e.type === 'splash'), long: s.t - state.t };
  }

  /** How far it is to the cup from everywhere, round all walls and water, in a grid of quarters. */
  function distances(level) {
    const Q = 4;
    const [w, h] = [Math.ceil(level.w * Q), Math.ceil(level.h * Q)];
    const far = new Float32Array(w * h).fill(Infinity);
    const free = new Uint8Array(w * h);
    const hits = (x, y) => level.lines.some(([a, b, c, d]) => { const [dx, dy] = [c - a, d - b]; const f = clamp(((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - a - dx * f, y - b - dy * f) < 0.2; }) || level.rocks.concat(level.mushrooms).some(([a, b, r]) => Math.hypot(x - a, y - b) < r + 0.1) || level.water.some((z) => inside(z, x, y));
    for (let i = 0; i < w * h; i++) free[i] = hits(((i % w) + 0.5) / Q, (Math.floor(i / w) + 0.5) / Q) ? 0 : 1;
    const cell = (x, y) => Math.floor(clamp(y, 0, level.h - 0.26) * Q) * w + Math.floor(clamp(x, 0, level.w - 0.26) * Q);
    const start = cell(...level.cup);
    far[start] = 0;
    let edge = [start];
    while (edge.length) {
      const next = new Set();
      for (const i of edge) {
        const [x, y] = [i % w, Math.floor(i / w)];
        const go = (j, d) => { if (free[j] && far[i] + d < far[j] - 1e-6) { far[j] = far[i] + d; next.add(j); } };
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) go((y + dy) * w + x + dx, Math.hypot(dx, dy) / Q);
        for (const [a, b, c, d] of level.moles) for (const [p, q] of [[[a, b], [c, d]], [[c, d], [a, b]]]) if (Math.hypot((x + 0.5) / Q - p[0], (y + 0.5) / Q - p[1]) < 0.4) go(cell(...q), 0.5);
      }
      edge = [...next];
    }
    return (x, y) => { let best = Infinity; for (const [dx, dy] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) best = Math.min(best, far[cell(x + dx, y + dy)]); return best; };
  }

  /** Good shots from here, the best first: { angle, power, x, y, over, cost }. */
  function shots(level, state, map, { angles = 120, powers = [0.2, 0.32, 0.45, 0.6, 0.78, 1] } = {}) {
    const list = [];
    for (let i = 0; i < angles; i++) for (const power of powers) {
      const angle = (i / angles) * Math.PI * 2;
      const end = roll(level, state, angle, power);
      if (end.wet) continue;
      list.push({ angle, power, end, cost: end.over ? -10 + power : map(end.x, end.y) + end.long * 0.02 });
    }
    return list.sort((a, b) => a.cost - b.cost);
  }
  /** The best shot, looked at more closely. */
  function best(level, state, map) {
    let [top] = shots(level, state, map);
    if (!top) return { angle: -Math.PI / 2, power: 0.3 };
    if (!top.end.over) for (let i = -10; i <= 10; i++) for (let k = -4; k <= 4; k++) {
      const [angle, power] = [top.angle + i * 0.008, clamp(top.power + k * 0.025, 0.08, 1)];
      const end = roll(level, state, angle, power);
      const cost = end.wet ? 99 : end.over ? -10 + power : map(end.x, end.y) + end.long * 0.02;
      if (cost < top.cost) top = { angle, power, end, cost };
    }
    return top;
  }

  return { HOLES, STEP, BALL, CUP, MOST, MILL, createLevel, height, slope, newGame, moving, inside, shoot, step, roll, distances, shots, best };
});
