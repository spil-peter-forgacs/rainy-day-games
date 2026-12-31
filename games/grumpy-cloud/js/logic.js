/*
 * Rules of Grumpy Cloud: balls hang on a rope, and a cloud in a bad mood floats above them. One shoots a hole and hits
 * the cloud through it. It takes revenge for every hit with a full new row, which closes the hole. Shots that do nothing
 * are counted, and after some of them a new row comes too.
 * The honeycomb is the one of Cloudburst.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../cloudburst/js/comb.js'));
  else root.Logic = factory(root.Comb);
})(typeof self !== 'undefined' ? self : this, function (Comb) {
  'use strict';

  const { COLS, HIGH } = Comb;
  const ROPE = 3; // y of the first row
  const SKY = 1.2; // y of the cloud
  const LINE = 11.6;
  const SHOOTER = { x: COLS / 2, y: 13.1 };
  const SPEED = 26;
  const FLATTEST = 0.16;

  /** What a level is made of. */
  const shapeOf = (level) => ({
    rows: Math.min(6, 2 + Math.floor((level + 1) / 4)),
    colors: Math.min(6, 3 + Math.floor(level / 8)),
    need: Math.min(6, 1 + Math.floor((level + 2) / 4)),
    patience: Math.max(3, 5 - Math.floor(level / 8)),
    wide: Math.max(1.05, 1.5 - level * 0.012), // half the width of the cloud
    speed: Math.min(1.5, 0.45 + level * 0.022),
    full: Math.min(1, 0.86 + level * 0.005),
  });

  function newGame(level) {
    const shape = shapeOf(level);
    const s = { level, seed: (level * 7919 + 13) | 0, rows: [], t: 0, daze: 0, phase: level * 1.7, hits: 0, misses: 0, shots: 0, added: 0, ball: null, slip: 0, now: 0, next: 0, over: false, won: false };
    for (let i = 0; i < shape.rows; i++) Comb.addRow(s, shape.colors, { full: shape.full });
    for (const [r, c] of Comb.loose(s.rows)) s.rows[r].cells[c] = Comb.NONE;
    s.now = draw(s);
    s.next = draw(s);
    return s;
  }
  function draw(s) {
    const can = Comb.left(s.rows);
    const list = can.length ? can : [0, 1, 2];
    return list[Math.floor(Comb.roll(s) * list.length)];
  }

  /** Where the cloud is, or will be after some seconds. It slows down at the sides. */
  function cloudAt(s, later = 0) {
    const { speed, wide } = shapeOf(s.level);
    const p = s.phase + later * speed * (s.daze > 0 ? 1.8 : 1);
    return { x: COLS / 2 + Math.sin(p) * (COLS / 2 - wide * 0.8), y: SKY + Math.sin(p * 2.7) * 0.16, wide, high: 0.72 };
  }
  const touches = (cloud, x, y) => ((x - cloud.x) / (cloud.wide + 0.35)) ** 2 + ((y - cloud.y) / (cloud.high + 0.35)) ** 2 < 1;

  /** Everything needed to take a shot back. */
  const keep = (s) => ({ rows: s.rows.map((r) => ({ odd: r.odd, cells: r.cells.slice() })), hits: s.hits, misses: s.misses, shots: s.shots, added: s.added, now: s.now, next: s.next, seed: s.seed });
  const back = (s, old) => Object.assign(s, old, { ball: null, slip: 0, over: false, daze: 0 });

  function shoot(s, angle) {
    if (s.over || s.won || s.ball || s.slip > 0) return false;
    const a = Math.max(-Math.PI / 2 + FLATTEST, Math.min(Math.PI / 2 - FLATTEST, angle));
    s.ball = { x: SHOOTER.x, y: SHOOTER.y, dx: Math.sin(a), dy: -Math.cos(a), color: s.now };
    s.now = s.next;
    s.next = draw(s);
    s.shots++;
    return true;
  }
  function swap(s) { if (s.over || s.won || s.ball) return false; [s.now, s.next] = [s.next, s.now]; return true; }

  function tick(s, dt, events) {
    s.t += dt;
    const { speed } = shapeOf(s.level);
    if (!s.won) s.phase += dt * speed * (s.daze > 0 ? 1.8 : 1);
    s.daze = Math.max(0, s.daze - dt);
    s.slip = Math.max(0, s.slip - dt * 3);
    const { ball } = s;
    if (!ball) return;
    for (let far = SPEED * dt; far > 0; far -= 0.2) {
      if (Comb.fly(ball, Math.min(0.2, far), s.rows, ROPE)) { settle(s, events); return; }
      if (ball.y < ROPE - 0.4 && touches(cloudAt(s), ball.x, ball.y)) { hit(s, events); return; }
      if (ball.y < -0.8) { s.ball = null; events.push({ type: 'gone', x: ball.x }); miss(s, events); return; }
    }
  }
  function hit(s, events) {
    const { x, y, color } = s.ball;
    s.ball = null;
    s.hits++;
    s.misses = 0;
    s.daze = 1.1;
    events.push({ type: 'hit', x, y, color });
    if (s.hits < shapeOf(s.level).need) { newRow(s, events, 1); return; }
    s.won = true;
    const fallen = [];
    s.rows.forEach((row, r) => row.cells.forEach((v, c) => { if (v !== Comb.NONE) fallen.push([Comb.xOf(row, c), ROPE + r * HIGH, v]); }));
    s.rows = [];
    events.push({ type: 'won', x, y, popped: [], fallen });
  }
  function settle(s, events) {
    const { ball } = s;
    s.ball = null;
    const spot = Comb.place(s.rows, ball.x, Math.max(0, ball.y - ROPE), false);
    if (!spot) return;
    const x = Comb.xOf(s.rows[spot[0]], spot[1]);
    const { popped, fallen } = Comb.land(s.rows, spot, ball.color);
    const down = ([a, b, c]) => [a, b + ROPE, c];
    events.push({ type: popped.length ? 'burst' : 'stick', x, y: ROPE + spot[0] * HIGH, color: ball.color, popped: popped.map(down), fallen: fallen.map(down) });
    if (popped.length) refill(s); else miss(s, events);
    check(s, events);
  }
  function refill(s) {
    const can = Comb.left(s.rows);
    if (can.length) { if (!can.includes(s.now)) s.now = draw(s); if (!can.includes(s.next)) s.next = draw(s); }
  }
  function miss(s, events) {
    const { patience, full } = shapeOf(s.level);
    s.misses++;
    if (s.misses >= patience) newRow(s, events, full);
  }
  function newRow(s, events, full) {
    const { colors } = shapeOf(s.level);
    s.misses = 0;
    s.added++;
    Comb.addRow(s, colors, { full });
    s.slip = 1;
    events.push({ type: 'row' });
    refill(s);
    check(s, events);
  }
  function check(s, events) {
    const low = Comb.lowest(s.rows);
    if (!s.over && low >= 0 && ROPE + low * HIGH > LINE) { s.over = true; events.push({ type: 'over' }); }
  }

  /** The way of a shot as things are now: { path, x, y, spot, free, time }; `free` when it gets past all balls. */
  function trace(s, angle) {
    const ball = { x: SHOOTER.x, y: SHOOTER.y, dx: Math.sin(angle), dy: -Math.cos(angle) };
    const path = [[ball.x, ball.y]];
    let far = 0;
    for (; far < 60; far += 0.12) {
      const { dx } = ball;
      const stop = Comb.fly(ball, 0.12, s.rows, ROPE);
      if (ball.dx !== dx) path.push([ball.x, ball.y]);
      if (stop) {
        path.push([ball.x, ball.y]);
        const rows = s.rows.map((r) => ({ odd: r.odd, cells: r.cells.slice() }));
        const spot = Comb.place(rows, ball.x, Math.max(0, ball.y - ROPE), false);
        return { path, rows, spot, free: false, x: spot ? Comb.xOf(rows[spot[0]], spot[1]) : ball.x, y: spot ? ROPE + spot[0] * HIGH : ball.y, time: far / SPEED };
      }
      if (ball.y < SKY) break;
    }
    path.push([ball.x, ball.y]);
    return { path, spot: null, free: true, x: ball.x, y: ball.y, time: far / SPEED };
  }

  /** A sensible shot: { angle, swap, sure } or null. `sure` when it hits the cloud if fired now. */
  function robot(s, aims = 91) {
    let best = null;
    for (let i = 0; i < aims; i++) {
      const angle = ((i / (aims - 1)) * 2 - 1) * (Math.PI / 2 - FLATTEST);
      const way = trace(s, angle);
      if (way.free) {
        const off = Math.abs(cloudAt(s, way.time).x - way.x);
        if (off < cloudAt(s).wide * 0.7 && s.daze <= 0) { const value = 100 - off; if (!best || value > best.value) best = { value, angle, swap: false, sure: true }; }
        continue;
      }
      if (!way.spot) continue;
      for (const change of s.now === s.next ? [false] : [false, true]) {
        const rows = way.rows.map((r) => ({ odd: r.odd, cells: r.cells.slice() }));
        const { popped, fallen } = Comb.land(rows, way.spot, change ? s.next : s.now);
        const holes = rows.length ? rows[0].cells.filter((v) => v === Comb.NONE).length : COLS;
        const value = popped.length * 1.5 + fallen.length * 2.5 + (popped.length ? holes * 2 : Comb.group(rows, ...way.spot).length * 1.2 - way.spot[0] * 0.5) - way.path.length * 0.1;
        if (!best || value > best.value) best = { value, angle, swap: change, sure: false };
      }
    }
    return best;
  }

  return { ROPE, SKY, LINE, SHOOTER, SPEED, FLATTEST, COLS, HIGH, shapeOf, newGame, cloudAt, keep, back, shoot, swap, tick, trace, robot };
});
