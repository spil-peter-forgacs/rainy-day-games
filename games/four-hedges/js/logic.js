/*
 * Rules of Four Hedges, without any drawing. The garden is 2 wide and 2 high with its middle at
 * 0,0. Its four sides are open. Raising a side lets a hedge grow there for a moment, which throws
 * a ball back. Sides: 0 right, 1 left, 2 down, 3 up.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STEP = 1 / 120;
  const R = 0.085; // radius of a ball
  const EDGE = 1; // where the hedges grow
  const UP = 0.42; // seconds a hedge stays
  const REST = 0.3; // seconds before the same side can grow again
  const LIVES = 3;
  const MODES = [
    { name: 'Easy', speed: 0.72, more: 0.011, top: 1.7, balls: [0] },
    { name: 'Quick', speed: 1.05, more: 0.016, top: 2.5, balls: [0] },
    { name: 'Two balls', speed: 0.62, more: 0.007, top: 1.35, balls: [0, 5] },
  ];

  /** Random numbers that are part of the state, so a game can be saved and tested. */
  function random(state) {
    state.seed = (state.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function newGame(mode, seed) {
    return { mode, seed, score: 0, lives: LIVES, balls: [], walls: [0, 0, 0, 0], wait: 0.7, over: false, star: null, streak: 0 };
  }

  const speedOf = (state) => { const { speed, more, top } = MODES[state.mode]; return Math.min(top, speed + more * state.score); };

  function serve(state) {
    const a = Math.floor(random(state) * 4) * (Math.PI / 2) + (random(state) - 0.5) * 0.7;
    state.balls.push({ x: 0, y: 0, dx: Math.cos(a), dy: Math.sin(a), spin: 0 });
  }

  const isUp = (state, side) => state.walls[side] > REST;
  /** Lets a hedge grow. Returns false while that side still rests. */
  function raise(state, side) {
    if (state.over || state.walls[side] > 0) return false;
    state.walls[side] = UP + REST;
    return true;
  }

  function step(state, events) {
    if (state.over) return;
    state.walls = state.walls.map((t) => Math.max(0, t - STEP));
    const wanted = MODES[state.mode].balls.filter((from) => state.score >= from).length;
    if (state.balls.length < wanted) {
      state.wait -= STEP;
      if (state.wait <= 0) { serve(state); state.wait = 0.9; events.push({ type: 'serve' }); }
    }
    const speed = speedOf(state) * STEP;
    for (const ball of state.balls.slice()) {
      ball.x += ball.dx * speed;
      ball.y += ball.dy * speed;
      ball.spin += (ball.dx + ball.dy) * speed * 5;
      [[ball.x, ball.dx, 0], [-ball.x, -ball.dx, 1], [ball.y, ball.dy, 2], [-ball.y, -ball.dy, 3]].forEach(([at, way, side]) => {
        if (way <= 0 || at < EDGE - R || at > EDGE + 0.02 || !isUp(state, side)) return;
        // Back into the garden, never too flat, so it keeps visiting all sides.
        const back = [Math.PI, 0, -Math.PI / 2, Math.PI / 2][side];
        const [ix, iy] = side < 2 ? [-ball.dx, ball.dy] : [ball.dx, -ball.dy];
        let a = Math.atan2(iy, ix) - back;
        a = Math.atan2(Math.sin(a), Math.cos(a)) + (random(state) - 0.5) * 0.9;
        a = Math.max(-1, Math.min(1, a)) + back;
        ball.dx = Math.cos(a);
        ball.dy = Math.sin(a);
        state.score++;
        state.streak++;
        events.push({ type: 'bounce', side, x: ball.x, y: ball.y });
      });
      if (state.star && Math.hypot(ball.x - state.star.x, ball.y - state.star.y) < R + 0.1) {
        events.push({ type: 'star', ...state.star });
        state.score += 3;
        state.star = null;
      }
      if (Math.abs(ball.x) > EDGE + 0.55 || Math.abs(ball.y) > EDGE + 0.55) {
        state.balls.splice(state.balls.indexOf(ball), 1);
        state.lives--;
        state.streak = 0;
        state.wait = 0.9;
        events.push({ type: 'lost', x: ball.x, y: ball.y });
        if (!state.lives) { state.over = true; events.push({ type: 'over' }); return; }
      }
    }
    if (!state.star && state.streak > 0 && state.streak % 6 === 0) {
      state.star = { x: (random(state) - 0.5) * 1.2, y: (random(state) - 0.5) * 1.2, left: 7 };
      state.streak++;
    }
    if (state.star && (state.star.left -= STEP) <= 0) state.star = null;
  }

  /** The side a ball will leave through and the seconds until then. */
  function ahead(state, ball) {
    const v = speedOf(state);
    const times = [[ball.dx, EDGE - R - ball.x, 0], [-ball.dx, EDGE - R + ball.x, 1], [ball.dy, EDGE - R - ball.y, 2], [-ball.dy, EDGE - R + ball.y, 3]]
      .filter(([way]) => way > 0.001).map(([way, far, side]) => [far / (way * v), side]).sort((a, b) => a[0] - b[0]);
    return { time: times[0][0], side: times[0][1] };
  }

  return { STEP, R, EDGE, UP, REST, LIVES, MODES, newGame, speedOf, raise, isUp, step, ahead };
});
