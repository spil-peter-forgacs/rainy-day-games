/*
 * Rules, ball flight and opponents of Table Tennis, without any drawing.
 *
 * Seen from above: the table is 2 * HALF wide and runs from y = 0 (opponent) to y = LONG (you).
 * A stroke is a straight line over the table with one bounce; `z` is the height. Bats stand on
 * the lines y = -EDGE and y = LONG + EDGE. Sides: 0 is the player, 1 the opponent.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HALF = 2.5;
  const LONG = 8;
  const EDGE = 0.75;
  const REACH = 0.72; // half a bat and half a ball
  const POINTS = 11;
  const STEP = 1 / 120;

  // speed: how fast the bat moves, slip: how far it is off, aim: how sharply it plays, power: speed of its strokes
  const RIVALS = [
    { name: 'Snail', speed: 2.1, slip: 0.42, aim: 0.45, power: 0.85 },
    { name: 'Duck', speed: 3.2, slip: 0.38, aim: 0.8, power: 1.03 },
    { name: 'Frog', speed: 4.4, slip: 0.4, aim: 0.88, power: 1.07 },
    { name: 'Fox', speed: 5.6, slip: 0.33, aim: 1.2, power: 1.2 },
  ];

  const newMatch = (rival) => ({
    rival, points: [0, 0], ball: null, bats: [0, 0], swing: [0, 0], goal: 0, rally: 0, longest: 0,
    server: 0, pause: 0, over: false, winner: -1,
  });

  const lineOf = (side) => (side ? -EDGE : LONG + EDGE);

  /** Sends the ball away from `side`: `aim` is where it bounces, sideways; `speed` is along the table. */
  function stroke(state, side, aim, speed) {
    const y = lineOf(side);
    const x = state.ball && !state.ball.dead ? state.ball.x : state.bats[side];
    const bounceY = side ? LONG * 0.76 : LONG * 0.24;
    const time = Math.abs(bounceY - y) / speed; // until the bounce
    const total = (LONG + 2 * EDGE) / speed;
    state.ball = { x, y, z: 0.5, x0: x, y0: y, vx: (aim - x) / time, vy: (bounceY - y) / time, t: 0, bounce: time, total, side, out: Math.abs(aim) > HALF, high: 0.55 + 5 / speed };
  }

  /** Where the ball crosses the line of the side it flies to. */
  const crossing = (ball) => ball.x0 + ball.vx * ball.total;

  /** How a bat sends the ball back, from where it was hit and how the bat moved. */
  function answer(state, side, power) {
    const { ball, bats, swing, rally } = state;
    const off = (ball.x - bats[side]) / REACH; // -1 to 1 along the bat
    const aim = ball.x * 0.35 + off * 1.35 + Math.max(-2.6, Math.min(2.6, swing[side] * 0.17));
    const speed = Math.min(16, (7.2 + Math.min(rally, 24) * 0.2) * power);
    return [aim, speed];
  }

  function serve(state, power = 1) {
    if (state.ball && !state.ball.dead) return;
    const side = state.server;
    state.ball = null;
    state.rally = 0;
    const aim = side ? state.bats[1] * -0.4 + (state.points[0] % 2 ? 0.9 : -0.9) : Math.max(-2, Math.min(2, state.bats[0] * 0.4 + state.swing[0] * 0.12));
    stroke(state, side, aim, 6.6 * power);
    plan(state, side ? 0.5 : Math.random());
  }

  /** The opponent decides where it will wait for the ball, a little off. */
  function plan(state, chance) {
    const rival = RIVALS[state.rival];
    if (state.ball.side === 1) { state.goal = 0; return; }
    const swift = Math.max(0, state.ball.total < 0.95 ? (0.95 - state.ball.total) * 1.6 : 0);
    const tired = Math.min(0.35, state.rally * 0.012);
    const off = (chance * 2 - 1) * (rival.slip + swift + tired) * 1.55;
    state.goal = crossing(state.ball) + off;
  }

  function score(state, side, why, events) {
    state.points[side]++;
    state.ball.dead = true;
    state.longest = Math.max(state.longest, state.rally);
    const [a, b] = state.points;
    events.push({ type: 'point', side, why });
    if (Math.max(a, b) >= POINTS && Math.abs(a - b) >= 2) {
      state.over = true;
      state.winner = a > b ? 0 : 1;
      events.push({ type: 'over' });
      return;
    }
    // Two serves each, one each from ten all.
    const played = a + b;
    state.server = played >= 20 ? played % 2 : Math.floor(played / 2) % 2;
    state.pause = 1.1;
  }

  /** Moves everything on by STEP. `batX` is where the player holds the bat, `lift` how fast it moves up. */
  function step(state, batX, lift, events, random = Math.random) {
    if (state.over) return;
    const limit = HALF + 0.6;
    const moved = Math.max(-limit, Math.min(limit, batX)) - state.bats[0];
    state.bats[0] += moved;
    state.swing[0] += (moved / STEP - state.swing[0]) * 0.12;
    const rival = RIVALS[state.rival];
    const way = state.goal - state.bats[1];
    const go = Math.sign(way) * Math.min(Math.abs(way), rival.speed * STEP);
    state.bats[1] += go;
    state.swing[1] = 0;

    const { ball } = state;
    if (!ball || ball.dead) {
      if (ball) { // keeps flying for a moment
        ball.t += STEP;
        ball.x += ball.vx * STEP;
        ball.y += ball.vy * STEP;
        ball.z = Math.max(0, ball.z - STEP * 2);
      }
      if (state.pause > 0) {
        state.pause -= STEP;
        if (state.pause <= 0) { state.ball = null; state.goal = 0; if (state.server === 1) state.pause = -0.7; else events.push({ type: 'yours' }); }
      } else if (state.pause < 0) {
        state.pause += STEP;
        if (state.pause >= 0) { state.pause = 0; serve(state); events.push({ type: 'hit', side: 1 }); }
      }
      return;
    }

    const before = ball.t;
    ball.t += STEP;
    ball.x = ball.x0 + ball.vx * ball.t;
    ball.y = ball.y0 + ball.vy * ball.t;
    if (ball.t < ball.bounce) {
      const k = ball.t / ball.bounce;
      ball.z = 0.5 * (1 - k) + 4 * ball.high * k * (1 - k);
    } else {
      const k = (ball.t - ball.bounce) / (ball.total - ball.bounce);
      ball.z = Math.max(0, 0.5 * k + 1.6 * k * (1 - k));
    }
    if (before < ball.bounce && ball.t >= ball.bounce) {
      if (ball.out) { score(state, 1 - ball.side, 'out', events); return; }
      events.push({ type: 'bounce', x: ball.x, y: ball.y });
    }
    if (ball.t < ball.total) return;

    const side = 1 - ball.side;
    if (Math.abs(ball.x - state.bats[side]) > REACH) { score(state, ball.side, 'missed', events); return; }
    state.rally++;
    let power = side ? rival.power : 1;
    let smash = false;
    if (!side && lift > 5) { power = Math.min(1.75, 1 + lift * 0.035); smash = true; }
    let [aim, speed] = answer(state, side, power);
    if (side) { // plays away from the player, now and then too far
      const away = state.bats[0] > 0 ? -1 : 1;
      aim = (random() < 0.65 ? away : -away) * (0.4 + random() * 1.55) * rival.aim;
      if (random() < 0.035) aim = Math.sign(aim) * (HALF + 0.25);
    } else if (smash) aim *= 1.25;
    stroke(state, side, aim, speed);
    events.push({ type: 'hit', side, smash });
    plan(state, random());
  }

  return { HALF, LONG, EDGE, REACH, POINTS, STEP, RIVALS, newMatch, lineOf, crossing, serve, step };
});
