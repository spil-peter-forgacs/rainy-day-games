/*
 * Physics, tables and scoring of the pinball game, without any drawing.
 *
 * Lengths are in units of the W x H table, times in seconds. Balls are circles; everything
 * they hit is a line, a round bumper or a flipper. The lower half is the same on all tables.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 10;
  const H = 17;
  const R = 0.34; // ball
  const STEP = 1 / 480;
  const GRAVITY = 12.5;
  const FASTEST = 30;
  const BALLS = 3;
  const MID = 4.6; // the lower half is mirrored around this line
  const LANE = { x: 9.3, y: 15.6 }; // where a ball waits for the launch
  const SAVED = 9; // seconds in which a lost ball comes back
  const FLIP = { length: 1.62, r: 0.19, rest: 0.5, up: -0.52, speed: 19 };

  const mirror = ([x1, y1, x2, y2, extra]) => [2 * MID - x1, y1, 2 * MID - x2, y2, extra];
  const chain = (points) => points.slice(1).map((p, i) => [...points[i], ...p]);

  /** Everything all tables share. A line is [x1, y1, x2, y2, { kick, gate, id }]. */
  function lowerHalf() {
    const side = [
      ...chain([[1.15, 11.3], [1.15, 13.25], [2.5, 14.15]]), // between the two lanes
      [2.05, 11, 2.05, 12.65], [2.05, 12.65, 3.05, 13.3], // sling, back and bottom
      [2.05, 11, 3.05, 13.3, { kick: 9, id: 'sling' }],
    ];
    const arch = Array.from({ length: 41 }, (_, i) => {
      const a = Math.PI + (Math.PI * i) / 40;
      return [5 + 4.7 * Math.cos(a), 5 + 4.7 * Math.sin(a)];
    });
    return [
      [0.3, 17.6, 0.3, 5], ...chain(arch), [9.7, 5, 9.7, 17.6],
      [8.9, 5.3, 8.9, 17.6], // the launch lane
      [8.9, 5.3, 9.7, 4.5, { gate: true }],
      ...side, ...side.map(mirror),
    ];
  }

  // Bumpers are [x, y, r], targets [x1, y1, x2, y2], lanes the x of the gaps between posts,
  // holes swallow a ball and spit it out at `out` with speed `to`.
  const TABLES = [
    {
      name: 'Garden',
      bumpers: [[3.3, 5.5, 0.62], [5.9, 5.5, 0.62], [4.6, 7.5, 0.62]],
      targets: [[0.45, 7, 0.45, 7.75], [0.45, 7.95, 0.45, 8.7], [0.45, 8.9, 0.45, 9.65]],
      lanes: { y: 2.1, xs: [2.5, 3.6, 4.7, 5.8] },
      holes: [{ x: 7.9, y: 8.2, out: [1, 5.6], to: [2, 3] }],
      lines: [[8.9, 9.2, 7.7, 10], [7.7, 10, 8.9, 10.6], [8.9, 7.2, 7.5, 6.8]],
    },
    {
      name: 'Pond',
      bumpers: [[4.6, 4.4, 0.55], [3, 6.1, 0.55], [6.2, 6.1, 0.55], [4.6, 7.8, 0.55]],
      targets: [[3.2, 9.6, 3.9, 9.6], [4.25, 9.6, 4.95, 9.6], [5.3, 9.6, 6, 9.6]],
      lanes: { y: 1.9, xs: [2.7, 3.7, 4.7, 5.7] },
      holes: [{ x: 1, y: 7.4, out: [8, 5.4], to: [-2.5, 3] }],
      lines: [[0.3, 6.2, 1.4, 6.5], [8.9, 8.2, 8, 9.1], [8, 9.1, 8.9, 9.7], [3, 9.35, 6.2, 9.35]],
    },
    {
      name: 'Thunder',
      bumpers: [[2.7, 4.6, 0.6], [4.6, 5.3, 0.6], [6.5, 4.6, 0.6], [2, 8, 0.5], [7.2, 8, 0.5]],
      targets: [[0.45, 9, 0.45, 9.75], [8.75, 9, 8.75, 9.75], [4.25, 7.2, 4.95, 7.2]],
      lanes: { y: 1.8, xs: [2.7, 3.7, 4.7, 5.7] },
      holes: [{ x: 4.6, y: 8, out: [1, 5.8], to: [2.4, 2] }],
      lines: [[4, 6.95, 5.2, 6.95], [4, 6.95, 4, 7.5], [5.2, 6.95, 5.2, 7.5]],
    },
  ];

  function makeTable(index) {
    const t = TABLES[index];
    const lines = lowerHalf().concat(t.lines);
    t.targets.forEach((line, i) => lines.push([...line, { id: 'target', i }]));
    const [first, last] = [t.lanes.xs[0], t.lanes.xs[t.lanes.xs.length - 1]];
    for (const x of t.lanes.xs) lines.push([x, t.lanes.y, x, t.lanes.y + 0.75]);
    const ready = lines.map(([x1, y1, x2, y2, extra]) => {
      const length = Math.hypot(x2 - x1, y2 - y1);
      return { x1, y1, x2, y2, length, ux: (x2 - x1) / length, uy: (y2 - y1) / length, ...extra };
    });
    return { index, name: t.name, lines: ready, bumpers: t.bumpers, targets: t.targets, lanes: t.lanes, holes: t.holes, first, last };
  }

  function newGame(table) {
    return {
      clock: 0, score: 0, ball: 1, over: false,
      balls: [waiting()], // more than one with multiball
      flips: [{ side: 1, angle: FLIP.rest, on: false, v: 0 }, { side: -1, angle: FLIP.rest, on: false, v: 0 }],
      lanes: [false, false, false], // rollovers at the top
      targets: table.targets.map(() => false),
      times: 1, // multiplier
      visits: 0, rounds: 0, extra: false, spare: 0,
      saved: 0, // until when a lost ball comes back
      rescued: false, // it does so once per ball
    };
  }

  const waiting = () => ({ x: LANE.x, y: LANE.y, vx: 0, vy: 0, lane: true, held: 0, still: 0 });
  const isWaiting = (state) => state.balls.some((b) => b.lane && b.y > LANE.y - 0.3 && Math.abs(b.vy) < 0.5);

  /** Shoots the waiting ball, power from 0 to 1. */
  function launch(state, power) {
    for (const b of state.balls) if (b.lane && b.y > LANE.y - 0.3) { b.vy = -(17 + 6.5 * power); if (!state.rescued) state.saved = Math.max(state.saved, state.clock + SAVED); }
  }

  const pivot = (flip) => [MID - flip.side * 2.06, 14.3];
  /** Tip of a flipper. */
  function tip(flip) {
    const [x, y] = pivot(flip);
    return [x + flip.side * Math.cos(flip.angle) * FLIP.length, y + Math.sin(flip.angle) * FLIP.length];
  }

  function add(state, events, points, x, y, type, more) {
    const gained = points * state.times;
    state.score += gained;
    events.push({ type, x, y, points: gained, ...more });
  }

  /** Bounces a ball off a surface with this normal. Returns the speed of the hit. */
  function bounce(b, nx, ny, soft, sx = 0, sy = 0) {
    const into = (b.vx - sx) * nx + (b.vy - sy) * ny;
    if (into >= 0) return 0;
    b.vx -= (1 + soft) * into * nx;
    b.vy -= (1 + soft) * into * ny;
    return -into;
  }

  function nearest(line, x, y) {
    const t = Math.max(0, Math.min(line.length, (x - line.x1) * line.ux + (y - line.y1) * line.uy));
    return [line.x1 + line.ux * t, line.y1 + line.uy * t];
  }

  function step(table, state, events) {
    if (state.over) return;
    state.clock += STEP;
    for (const flip of state.flips) {
      const goal = flip.on ? FLIP.up : FLIP.rest;
      const way = Math.sign(goal - flip.angle);
      const next = flip.angle + way * FLIP.speed * STEP;
      flip.v = way && (goal - next) * way > 0 ? way * FLIP.speed : 0;
      flip.angle = flip.v ? next : goal;
    }
    for (const b of state.balls) moveBall(table, state, b, events);
    // Two balls push each other apart.
    for (let i = 0; i < state.balls.length; i++) {
      for (let j = i + 1; j < state.balls.length; j++) {
        const [a, b] = [state.balls[i], state.balls[j]];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d >= 2 * R || !d || a.held || b.held) continue;
        const [nx, ny] = [(b.x - a.x) / d, (b.y - a.y) / d];
        const push = (2 * R - d) / 2;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (v > 0) { a.vx -= v * nx; a.vy -= v * ny; b.vx += v * nx; b.vy += v * ny; }
      }
    }
    const before = state.balls.length;
    state.balls = state.balls.filter((b) => b.y < H + 0.6);
    if (state.balls.length < before && !state.balls.length) lose(table, state, events);
  }

  function lose(table, state, events) {
    if (state.clock < state.saved) { // came back too soon to count
      state.balls = [waiting()];
      state.saved = 0;
      state.rescued = true;
      events.push({ type: 'saved' });
      return;
    }
    events.push({ type: 'lost' });
    if (state.spare) state.spare--;
    else state.ball++;
    if (state.ball > BALLS) { state.ball = BALLS; state.over = true; events.push({ type: 'over' }); return; }
    state.times = 1;
    state.rescued = false;
    state.lanes = [false, false, false];
    state.balls = [waiting()];
  }

  function moveBall(table, state, b, events) {
    if (b.held > 0) { // inside a pipe
      b.held -= STEP;
      if (b.held <= 0) {
        const { out, to } = table.holes[b.hole];
        Object.assign(b, { x: out[0], y: out[1], vx: to[0], vy: to[1], held: 0 });
        events.push({ type: 'out', x: b.x, y: b.y });
      }
      return;
    }
    b.vy += GRAVITY * STEP;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > FASTEST) { b.vx *= FASTEST / speed; b.vy *= FASTEST / speed; }
    const lastY = b.y;
    b.x += b.vx * STEP;
    b.y += b.vy * STEP;
    if (b.lane) {
      if (b.y > LANE.y) { b.y = LANE.y; b.vy = Math.min(0, -b.vy * 0.2); if (Math.abs(b.vy) < 0.4) b.vy = 0; }
      if (b.y < 4 && b.x < 9.1) b.lane = false;
    }

    for (const line of table.lines) {
      if (line.gate && b.lane) continue;
      const [px, py] = nearest(line, b.x, b.y);
      const dx = b.x - px;
      const dy = b.y - py;
      const d = Math.hypot(dx, dy);
      if (d >= R || !d) continue;
      const [nx, ny] = [dx / d, dy / d];
      b.x = px + nx * R;
      b.y = py + ny * R;
      const hit = bounce(b, nx, ny, line.id === 'target' ? 0.55 : 0.42);
      if (line.kick && hit > 1.2) {
        b.vx += nx * line.kick;
        b.vy += ny * line.kick;
        add(state, events, 10, px, py, 'sling', { side: b.x < MID ? 1 : -1 });
      } else if (line.id === 'target' && hit > 0.8) hitTarget(table, state, line.i, px, py, events);
      else if (hit > 5) events.push({ type: 'wall' });
    }

    table.bumpers.forEach(([x, y, r], i) => {
      const dx = b.x - x;
      const dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d >= r + R || !d) return;
      const [nx, ny] = [dx / d, dy / d];
      b.x = x + nx * (r + R);
      b.y = y + ny * (r + R);
      bounce(b, nx, ny, 0.3);
      b.vx += nx * 7.5;
      b.vy += ny * 7.5;
      add(state, events, 100, x, y, 'bumper', { i });
    });

    for (const flip of state.flips) {
      const [ax, ay] = pivot(flip);
      const [tx, ty] = tip(flip);
      const t = Math.max(0, Math.min(1, ((b.x - ax) * (tx - ax) + (b.y - ay) * (ty - ay)) / FLIP.length ** 2));
      const [px, py] = [ax + (tx - ax) * t, ay + (ty - ay) * t];
      const dx = b.x - px;
      const dy = b.y - py;
      const d = Math.hypot(dx, dy);
      const reach = R + FLIP.r * (1.15 - 0.35 * t);
      if (d >= reach || !d) continue;
      const [nx, ny] = [dx / d, dy / d];
      b.x = px + nx * reach;
      b.y = py + ny * reach;
      const w = flip.v * flip.side; // speed of the flipper where the ball touches it
      bounce(b, nx, ny, flip.v ? 0.25 : 0.3, -w * (py - ay), w * (px - ax));
    }

    // Rolling through the lanes at the top.
    const middle = table.lanes.y + 0.4;
    if ((lastY - middle) * (b.y - middle) <= 0) {
      for (let i = 0; i < 3; i++) {
        if (b.x < table.lanes.xs[i] || b.x > table.lanes.xs[i + 1] || state.lanes[i]) continue;
        state.lanes[i] = true;
        add(state, events, 250, b.x, middle, 'lane', { i });
        if (state.lanes.every(Boolean)) {
          state.lanes = [false, false, false];
          state.times = Math.min(5, state.times + 1);
          add(state, events, 500, b.x, middle, 'times');
        }
      }
    }

    table.holes.forEach(({ x, y }, k) => {
      if (Math.hypot(b.x - x, b.y - y) > 0.4 || b.y - lastY < -0.05) return;
      state.visits++;
      Object.assign(b, { x, y, vx: 0, vy: 0, held: 0.9, hole: k });
      add(state, events, 500 * Math.min(6, state.visits), x, y, 'hole');
    });

    // A ball that found a resting place gets a push.
    if (!b.lane && Math.hypot(b.vx, b.vy) < 0.35) {
      b.still += STEP;
      if (b.still > 1.2 && !state.flips.some((f) => f.on)) { b.still = 0; b.vx += b.x < MID ? 2 : -2; b.vy -= 3; }
    } else b.still = 0;
    if (b.lane && b.x < 8.9 && b.y > 5.3) b.lane = false;
  }

  /** Every target waters a flower. All of them bring an extra ball, and later multiball. */
  function hitTarget(table, state, i, x, y, events) {
    if (state.targets[i]) { add(state, events, 50, x, y, 'target', { i }); return; }
    state.targets[i] = true;
    add(state, events, 500, x, y, 'flower', { i });
    if (!state.targets.every(Boolean)) return;
    state.targets = state.targets.map(() => false);
    state.rounds++;
    add(state, events, 3000, x, y, 'watered');
    if (!state.extra) { state.extra = true; state.spare++; events.push({ type: 'extra' }); return; }
    if (state.balls.length > 1) return;
    for (let k = 0; k < 2; k++) state.balls.push({ x: 4.2 + k * 0.8, y: 3.6, vx: k ? 2 : -2, vy: 0, lane: false, held: 0, still: 0 });
    state.saved = Math.max(state.saved, state.clock + SAVED);
    events.push({ type: 'multi' });
  }

  function setFlip(state, k, on) {
    if (state.flips[k].on === on) return;
    state.flips[k].on = on;
    if (on) state.lanes = k ? [state.lanes[2], state.lanes[0], state.lanes[1]] : [state.lanes[1], state.lanes[2], state.lanes[0]];
  }

  /** A push against the table. */
  function nudge(state, way) {
    for (const b of state.balls) if (!b.lane && !b.held) { b.vx += way * 1.8; b.vy -= 1.6; }
  }

  return { W, H, R, STEP, BALLS, MID, LANE, FLIP, TABLES, makeTable, newGame, isWaiting, launch, pivot, tip, step, setFlip, nudge };
});
