/* The rules of the golf course, without any drawing: rolling, bouncing, water, sand, and a computer that finds shots. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./holes.js'));
  else root.Logic = factory(root.HOLES);
})(typeof self !== 'undefined' ? self : this, function (HOLES) {
  'use strict';

  const [W, H] = [10, 15];
  const STEP = 1 / 200;
  const BALL = 0.2;
  const CUP = 0.36;
  const FAST = 7.2; // a faster ball rolls over the cup
  const MOST = 14; // speed of the hardest shot
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /** After the 18 holes the same ones come mirrored. */
  function createLevel(number) {
    const hole = HOLES[(number - 1) % HOLES.length];
    const mirror = Math.floor((number - 1) / HOLES.length) % 2 === 1;
    const X = (x) => (mirror ? W - x : x);
    const line = (flat) => flat.map((v, i) => (i % 2 ? v : X(v)));
    const pairs = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
    const spots = (list = []) => list.map(([x, ...rest]) => [X(x), ...rest]);
    const level = {
      number, name: hole.name, par: hole.par || 0, tee: [X(hole.tee[0]), hole.tee[1]], cup: [X(hole.cup[0]), hole.cup[1]],
      edge: pairs(line(hole.edge)), blocks: (hole.blocks || []).map((b) => pairs(line(b))), walls: (hole.walls || []).map(line),
      rocks: spots(hole.rocks), mushrooms: spots(hole.mushrooms), sand: spots(hole.sand), water: spots(hole.water),
      slopes: (hole.slopes || []).map(([x, y, w, h, ax, ay]) => [mirror ? W - x - w : x, y, w, h, mirror ? -ax : ax, ay]),
      mills: (hole.mills || []).map(([x, y, long, n, turn]) => [X(x), y, long, n, mirror ? -turn : turn]),
      gates: (hole.gates || []).map(([a, b, c, d, wx, wy, time]) => [X(a), b, X(c), d, mirror ? -wx : wx, wy, time]),
      moles: (hole.moles || []).map(line),
    };
    const round = (points) => points.map((p, i) => [...p, ...points[(i + 1) % points.length]]);
    level.lines = [...round(level.edge), ...level.blocks.flatMap(round), ...level.walls];
    level.lively = level.mills.length + level.gates.length > 0;
    return level;
  }

  const newGame = (level) => ({ x: level.tee[0], y: level.tee[1], vx: 0, vy: 0, t: 0, rolling: false, hits: 0, from: level.tee.slice(), mole: -1, over: false });

  const inside = ([cx, cy, rx, ry, square], x, y) => (square ? Math.abs(x - cx) < rx && Math.abs(y - cy) < ry : ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1);
  /** The lines that move, at a time: sails of the mills and gates, each with the speed of its middle. */
  function moving(level, t) {
    const list = [];
    for (const [x, y, long, n, turn] of level.mills) for (let i = 0; i < n; i++) { const a = (t * turn + i / n) * Math.PI * 2; list.push([x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, x + Math.cos(a) * long, y + Math.sin(a) * long, x, y, turn * Math.PI * 2]); }
    for (const [a, b, c, d, wx, wy, time] of level.gates) { const k = (1 - Math.cos((t / time) * Math.PI * 2)) / 2; list.push([a + wx * k, b + wy * k, c + wx * k, d + wy * k]); }
    return list;
  }

  function shoot(state, angle, power) {
    state.from = [state.x, state.y];
    state.vx = Math.cos(angle) * power * MOST;
    state.vy = Math.sin(angle) * power * MOST;
    state.rolling = true;
    state.hits++;
  }

  /** One step of time. `events` gets what happened. */
  function step(level, s, events) {
    s.t += STEP;
    if (!s.rolling || s.over) return;
    let ax = 0;
    let ay = 0;
    for (const [x, y, w, h, px, py] of level.slopes) if (s.x > x && s.x < x + w && s.y > y && s.y < y + h) { ax += px; ay += py; }
    const speed = Math.hypot(s.vx, s.vy);
    const sandy = level.sand.some((z) => inside(z, s.x, s.y));
    const brake = ((sandy ? 13 : 2.3) + speed * (sandy ? 1.2 : 0.38)) * STEP;
    const k = speed > brake ? (speed - brake) / speed : 0;
    s.vx = s.vx * k + ax * STEP;
    s.vy = s.vy * k + ay * STEP;
    s.x += s.vx * STEP;
    s.y += s.vy * STEP;

    const bounce = (px, py, r, spring, kind, push = 0) => {
      const dx = s.x - px;
      const dy = s.y - py;
      const far = Math.hypot(dx, dy);
      if (far >= r || far === 0) return;
      const [nx, ny] = [dx / far, dy / far];
      s.x = px + nx * r;
      s.y = py + ny * r;
      const along = s.vx * nx + s.vy * ny - push;
      if (along < 0) { s.vx -= (1 + spring) * along * nx; s.vy -= (1 + spring) * along * ny; if (along < -0.5) events.push({ type: kind, speed: -along }); }
      if (kind === 'mushroom') { const out = s.vx * nx + s.vy * ny; if (out < 5) { s.vx += (5 - out) * nx; s.vy += (5 - out) * ny; } }
    };
    const near = ([ax2, ay2, bx, by]) => { const [dx, dy] = [bx - ax2, by - ay2]; const f = clamp(((s.x - ax2) * dx + (s.y - ay2) * dy) / (dx * dx + dy * dy), 0, 1); return [ax2 + dx * f, ay2 + dy * f]; };
    for (const line of level.lines) { const [px, py] = near(line); bounce(px, py, BALL + 0.09, 0.72, 'wall'); }
    if (level.lively) for (const line of moving(level, s.t)) {
      const [px, py] = near(line);
      const far = Math.hypot(s.x - px, s.y - py) || 1;
      const push = line.length > 4 ? ((s.x - px) * -(py - line[5]) + (s.y - py) * (px - line[4])) / far * line[6] : 0; // the sail pushes
      bounce(px, py, BALL + 0.12, 0.6, 'sail', Math.max(0, push));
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
    if (v < 0.09 && Math.hypot(ax, ay) < 2.4) { s.vx = s.vy = 0; s.rolling = false; events.push({ type: 'still' }); }
  }

  /** Where a shot ends: { x, y, over, wet, t }. */
  function roll(level, state, angle, power) {
    const s = { ...state };
    shoot(s, angle, power);
    const events = [];
    const until = s.t + 14;
    while (s.rolling && s.t < until) step(level, s, events);
    return { ...s, wet: events.some((e) => e.type === 'splash'), long: s.t - state.t };
  }

  /** How far it is to the cup from everywhere, round all walls and water, in a grid of quarters. */
  function distances(level) {
    const Q = 4;
    const [w, h] = [W * Q, H * Q];
    const far = new Float32Array(w * h).fill(Infinity);
    const free = new Uint8Array(w * h);
    const hits = (x, y) => level.lines.some(([a, b, c, d]) => { const [dx, dy] = [c - a, d - b]; const f = clamp(((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - a - dx * f, y - b - dy * f) < 0.2; }) || level.rocks.concat(level.mushrooms).some(([a, b, r]) => Math.hypot(x - a, y - b) < r + 0.1) || level.water.some((z) => inside(z, x, y));
    for (let i = 0; i < w * h; i++) free[i] = hits(((i % w) + 0.5) / Q, (Math.floor(i / w) + 0.5) / Q) ? 0 : 1;
    const cell = (x, y) => Math.floor(clamp(y, 0, H - 0.01) * Q) * w + Math.floor(clamp(x, 0, W - 0.01) * Q);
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

  return { W, H, HOLES, STEP, BALL, CUP, MOST, createLevel, newGame, moving, inside, shoot, step, roll, distances, shots, best };
});
