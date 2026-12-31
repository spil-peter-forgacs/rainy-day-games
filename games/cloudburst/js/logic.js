/*
 * Rules of Cloudburst: a cloud of balls sinks without a break. Three of a colour burst, what hangs on nothing falls,
 * and falling balls make the cloud lighter, so it goes up a little. The honeycomb itself is in comb.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./comb.js'));
  else root.Logic = factory(root.Comb);
})(typeof self !== 'undefined' ? self : this, function (Comb) {
  'use strict';

  const { COLS, HIGH, NONE } = Comb;
  const LINE = 11.6; // lower than this no ball may come
  const SHOOTER = { x: COLS / 2, y: 13.1 };
  const SPEED = 24;
  const FLATTEST = 0.16;
  const WAIT = 0.22; // seconds between two shots
  const MODES = [
    { name: 'Drizzle', colors: 4, start: 5, pace: 0.085, more: 0.0011 },
    { name: 'Shower', colors: 5, start: 5, pace: 0.105, more: 0.0014 },
    { name: 'Storm', colors: 6, start: 6, pace: 0.12, more: 0.0017 },
  ];

  function newGame(mode, seed) {
    const s = { mode, seed: seed | 0, rows: [], top: 0.5, added: 0, score: 0, burst: 0, chain: 0, balls: [], now: 0, next: 0, wait: 0, lift: 0, over: false };
    for (let i = 0; i < MODES[mode].start; i++) row(s);
    s.now = draw(s);
    s.next = draw(s);
    return s;
  }
  function row(s) {
    const { colors } = MODES[s.mode];
    Comb.addRow(s, colors, { full: s.added < 5 ? 1 : 0.94, sun: s.added < 5 ? 0 : 0.022 });
    s.added++;
  }
  /** The next colour, always one that hangs low enough to be of use. */
  function draw(s) {
    const can = Comb.left(s.rows.slice(1));
    const list = can.length ? can : [0, 1, 2];
    return list[Math.floor(Comb.roll(s) * list.length)];
  }

  /** Units the cloud sinks per second. With much free sky it hurries. */
  function pace(s) {
    const { pace: base, more } = MODES[s.mode];
    const low = s.top + Comb.lowest(s.rows) * HIGH;
    return (base + s.added * more) * (low < 4 ? 7 : low < 6 ? 2.2 : 1);
  }

  function shoot(s, angle) {
    if (s.over || s.wait > 0) return false;
    const a = Math.max(-Math.PI / 2 + FLATTEST, Math.min(Math.PI / 2 - FLATTEST, angle));
    s.balls.push({ x: SHOOTER.x, y: SHOOTER.y, dx: Math.sin(a), dy: -Math.cos(a), color: s.now });
    s.now = s.next;
    s.next = draw(s);
    s.wait = WAIT;
    return true;
  }
  function swap(s) { if (s.over) return false; [s.now, s.next] = [s.next, s.now]; return true; }

  function tick(s, dt, events) {
    if (s.over) return;
    s.wait = Math.max(0, s.wait - dt);
    if (s.lift > 0) { const d = Math.min(s.lift, dt * 2.4); s.lift -= d; s.top -= d; } else s.top += pace(s) * dt;
    while (s.top > 0.5) { row(s); s.top -= HIGH; events.push({ type: 'row' }); }
    s.balls = s.balls.filter((ball) => {
      if (!Comb.fly(ball, SPEED * dt, s.rows, s.top) && ball.y > s.top) return true;
      settle(s, ball, events);
      return false;
    });
    const low = Comb.lowest(s.rows);
    if (low >= 0 && s.top + low * HIGH > LINE) { s.over = true; events.push({ type: 'over' }); }
  }

  function settle(s, ball, events) {
    const spot = Comb.place(s.rows, ball.x, Math.max(0, ball.y - s.top));
    if (!spot) return;
    const top = s.top;
    const result = Comb.land(s.rows, spot, ball.color);
    const n = result.popped.length;
    const event = { type: n ? 'burst' : 'stick', x: Comb.xOf(s.rows[spot[0]] || { odd: false }, spot[1]), y: top + spot[0] * HIGH, color: ball.color, popped: result.popped.map(([x, y, c]) => [x, y + top, c]), fallen: result.fallen.map(([x, y, c]) => [x, y + top, c]), suns: result.suns };
    if (n) {
      s.chain++;
      s.burst += n + result.fallen.length;
      event.points = (n * 10 + result.fallen.length * 20) * Math.min(5, s.chain) * (1 + s.mode) + (ball.bounced ? 20 : 0);
      event.chain = s.chain;
      s.score += event.points;
      s.lift = Math.min(1.6, s.lift + result.fallen.length * 0.07 + (n > 5 ? 0.25 : 0));
    } else s.chain = 0;
    events.push(event);
    // A colour that is gone from the cloud is of no use.
    const can = Comb.left(s.rows);
    if (can.length) { if (!can.includes(s.now)) s.now = draw(s); if (!can.includes(s.next)) s.next = draw(s); }
  }

  /** Where a shot would go if the cloud stood still: { path, x, y }. */
  function trace(s, angle) {
    const ball = { x: SHOOTER.x, y: SHOOTER.y, dx: Math.sin(angle), dy: -Math.cos(angle) };
    const path = [[ball.x, ball.y]];
    for (let i = 0; i < 400; i++) {
      const { dx } = ball;
      const hit = Comb.fly(ball, 0.12, s.rows, s.top);
      if (ball.dx !== dx) path.push([ball.x, ball.y]);
      if (hit || ball.y <= s.top) break;
    }
    path.push([ball.x, ball.y]);
    const rows = s.rows.map((r) => ({ odd: r.odd, cells: r.cells.slice() }));
    const spot = Comb.place(rows, ball.x, Math.max(0, ball.y - s.top));
    return { path, rows, spot, x: spot ? Comb.xOf(rows[spot[0]], spot[1]) : ball.x, y: spot ? s.top + spot[0] * HIGH : ball.y };
  }

  /** A sensible shot, for the hint and the tests: { angle, swap }. */
  function robot(s, aims = 61) {
    let best = null;
    for (let i = 0; i < aims; i++) {
      const angle = ((i / (aims - 1)) * 2 - 1) * (Math.PI / 2 - FLATTEST);
      const way = trace(s, angle);
      if (!way.spot) continue;
      for (const change of s.now === s.next ? [false] : [false, true]) {
        const rows = way.rows.map((r) => ({ odd: r.odd, cells: r.cells.slice() }));
        const color = change ? s.next : s.now;
        const { popped, fallen } = Comb.land(rows, way.spot, color);
        const friends = popped.length ? 0 : Comb.group(rows, ...way.spot).length;
        const value = popped.length * 2 + fallen.length * 4 + friends * 1.2 + (popped.length ? Math.max(0, ...popped.map((p) => p[1])) : -way.spot[0]) * 0.35 - way.path.length * 0.1;
        if (!best || value > best.value) best = { value, angle, swap: change };
      }
    }
    return best;
  }

  return { MODES, LINE, SHOOTER, FLATTEST, SPEED, NONE, COLS, HIGH, newGame, pace, shoot, swap, tick, trace, robot };
});
