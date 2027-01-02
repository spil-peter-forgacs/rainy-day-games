/*
 * The rules of Puffball Push: animals in a maze push puffballs at each other. A pushed puffball rolls until something
 * stops it, and bursts a little later, or at once when it meets somebody. Who gets the cloud sneezes; who has no
 * handkerchief left is out. The last one in the maze wins.
 *
 * Cells are numbered row by row. Directions are 0 up, 1 right, 2 down, 3 left. Time goes in steps of STEP seconds.
 */
(function (root) {
  'use strict';

  const W = 9;
  const H = 11;
  const STEP = 1 / 60;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const FUSE = 2.3;
  const ROLL = 8.5; // cells a second
  const REACH = 2; // how far a cloud goes at first
  const CLOUD = 0.5;
  const HURRY = 35;
  const WHO = ['duck', 'frog', 'mouse', 'mole', 'cat', 'owl'];
  const at = (x, y) => y * W + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const next = (cell, d) => { const x = cell % W + DIRS[d][0]; const y = Math.floor(cell / W) + DIRS[d][1]; return inside(x, y) ? at(x, y) : -1; };

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Levels ---------- */

  const STONE = 1;
  const BUSH = 2;
  const CORNERS = [at(0, H - 1), at(W - 1, 0), at(0, 0), at(W - 1, H - 1)];

  /** Every free cell can be reached, and has at least `least` ways out. */
  function roomy(grid, least = 2) {
    const seen = new Set([CORNERS[0]]);
    const list = [CORNERS[0]];
    for (const c of list) {
      let ways = 0;
      for (let d = 0; d < 4; d++) { const n = next(c, d); if (n >= 0 && !grid[n]) { ways++; if (!seen.has(n)) { seen.add(n); list.push(n); } } }
      if (ways < least) return false;
    }
    return seen.size === grid.filter((c) => !c).length;
  }
  function createLevel(number) {
    const random = rng(number * 977 + 5);
    const hard = Math.min(1, (number - 1) / 34);
    const grid = new Array(W * H).fill(0);
    for (let y = 1; y < H; y += 2) for (let x = 1; x < W; x += 2) grid[at(x, y)] = STONE;
    // Each maze looks a little different, but the same from every corner.
    for (let n = 0; n < (number < 3 ? 2 : 9); n++) {
      const c = Math.floor(random() * grid.length);
      const twin = grid.length - 1 - c;
      const x = c % W;
      const y = Math.floor(c / W);
      if (Math.min(x, W - 1 - x) + Math.min(y, H - 1 - y) < 3) continue;
      const old = [grid[c], grid[twin]];
      grid[c] = grid[twin] = grid[c] ? 0 : STONE;
      if (!roomy(grid)) [grid[c], grid[twin]] = old;
    }
    const near = (c) => CORNERS.some((k) => Math.abs(k % W - c % W) + Math.abs(Math.floor(k / W) - Math.floor(c / W)) < 3);
    const much = number < 2 ? 0.08 : 0.16 + random() * 0.14;
    for (let c = 0; c < grid.length; c++) if (!grid[c] && !near(c) && random() < much) {
      grid[c] = BUSH;
      if (!roomy(grid, 1)) grid[c] = 0; // nobody is shut in
    }
    const rivals = number < 3 ? 1 : number < 8 ? 2 : 3;
    const others = WHO.slice(1).sort(() => random() - 0.5);
    return {
      level: number, grid, balls: number < 3 ? 6 : 8, wait: 1.7 - hard * 0.6,
      people: [{ who: 'duck', cell: CORNERS[0], lives: number < 15 ? 3 : 2 }].concat(Array.from({ length: rivals }, (_, i) => ({
        who: others[i], cell: CORNERS[i + 1], lives: number > 20 && i === 0 ? 2 : 1,
        skill: Math.min(1, 0.08 + hard * 0.8 + random() * 0.12), pace: 2.5 + hard * 1.25,
      }))),
    };
  }

  /* ---------- A game ---------- */

  function begin(level, random = Math.random) {
    const s = {
      level, random, grid: level.grid.slice(), time: 0, grow: 0.4, balls: [], clouds: [], over: '', nextBall: 1,
      people: level.people.map((p, i) => ({ id: i, who: p.who, lives: p.lives, skill: p.skill, pace: p.pace || 3.9, cell: p.cell, to: p.cell, f: 0, d: i === 1 ? 2 : 0, want: -1, once: -1, rest: i ? 0.6 + i * 0.2 : 0, safe: 0, out: false, plan: null, pushed: 0 })),
    };
    for (let n = 0; n < 3; n++) sprout(s, 5);
    return s;
  }
  const where = (p) => ({ x: p.cell % W + (p.to % W - p.cell % W) * p.f, y: Math.floor(p.cell / W) + (Math.floor(p.to / W) - Math.floor(p.cell / W)) * p.f });
  const ballAt = (s, cell) => s.balls.find((b) => b.cell === cell || b.to === cell);
  const free = (s, cell) => cell >= 0 && !s.grid[cell] && !ballAt(s, cell);

  /** A new puffball comes out of the ground, where it is not right beside anybody. */
  function sprout(s, far = 3, fuse = 0) {
    const list = [];
    for (let c = 0; c < s.grid.length; c++) {
      if (!free(s, c)) continue;
      if (s.people.some((p) => { if (p.out) return false; const w = where(p); return Math.abs(w.x - c % W) + Math.abs(w.y - Math.floor(c / W)) < far; })) continue;
      // Not where nobody could push it anywhere.
      let ways = 0;
      for (let d = 0; d < 4; d++) { const a = next(c, d); const b = next(c, (d + 2) % 4); if (a >= 0 && b >= 0 && !s.grid[a] && !s.grid[b]) ways++; }
      if (ways) list.push(c);
    }
    if (!list.length) return;
    const cell = list[Math.floor(s.random() * list.length)];
    s.balls.push({ id: s.nextBall++, cell, to: cell, f: 0, d: -1, fuse, by: -1, born: s.time });
  }
  /** Clouds grow when it takes long. */
  const reachOf = (s) => REACH + Math.max(0, Math.min(6, Math.ceil((s.time - HURRY) / 8)));
  /** All cells that a cloud from here fills. Bushes stop it and are gone. */
  function spread(s, cell) {
    const list = [cell];
    const reach = reachOf(s);
    for (let d = 0; d < 4; d++) { let c = cell; for (let n = 0; n < reach; n++) { c = next(c, d); if (c < 0 || s.grid[c] === STONE) break; list.push(c); if (s.grid[c] === BUSH) break; } }
    return list;
  }
  function burst(s, ball, events) {
    s.balls.splice(s.balls.indexOf(ball), 1);
    const cell = ball.f > 0.5 ? ball.to : ball.cell;
    const cells = spread(s, cell);
    s.clouds.push({ id: ball.id, cell, cells, left: CLOUD, by: ball.by });
    for (const c of cells) {
      if (s.grid[c] === BUSH) { s.grid[c] = 0; events.push({ type: 'bush', cell: c }); }
      for (const b of s.balls) if ((b.cell === c || b.to === c) && !(b.fuse && b.fuse < 0.14)) b.fuse = 0.14;
    }
    events.push({ type: 'burst', cell, cells });
  }
  /** Pushes the ball in front of somebody. A ball that can't roll only begins to hiss. */
  function push(s, p, ball, d, events) {
    if (ball.d >= 0) return;
    ball.by = p.id;
    if (!ball.fuse) ball.fuse = FUSE;
    const n = next(ball.cell, d);
    if (free(s, n)) { ball.d = d; ball.to = n; ball.f = 0; events.push({ type: 'push', cell: ball.cell, by: p.id }); } else events.push({ type: 'hiss', cell: ball.cell, by: p.id });
    p.rest = 0.16;
    p.pushed = s.time;
  }

  function step(s, events = []) {
    if (s.over) return events;
    s.time += STEP;
    for (const p of s.people) if (!p.out) walk(s, p, events);
    // Balls
    for (const b of s.balls.slice()) {
      if (!s.balls.includes(b)) continue;
      if (b.fuse) { b.fuse -= STEP; if (b.fuse <= 0) { burst(s, b, events); continue; } }
      if (b.d < 0) continue;
      b.f += STEP * ROLL;
      const x = b.cell % W + DIRS[b.d][0] * b.f;
      const y = Math.floor(b.cell / W) + DIRS[b.d][1] * b.f;
      const met = s.people.find((p) => { if (p.out || p.safe > 0) return false; const w = where(p); return (p.id !== b.by || s.time - (b.since || 0) > 0.3) && Math.abs(w.x - x) + Math.abs(w.y - y) < 0.62; });
      if (met) { burst(s, b, events); continue; }
      if (b.f >= 1) {
        b.cell = b.to;
        const n = next(b.cell, b.d);
        if (n >= 0 && !s.grid[n] && !s.balls.some((o) => o !== b && (o.cell === n || o.to === n))) { b.to = n; b.f -= 1; } else { b.to = b.cell; b.f = 0; b.d = -1; events.push({ type: 'stop', cell: b.cell }); }
      }
    }
    // Clouds
    for (const c of s.clouds) {
      c.left -= STEP;
      if (c.left < 0.12) continue;
      for (const p of s.people) {
        if (p.out || p.safe > 0) continue;
        const w = where(p);
        if (!c.cells.some((k) => Math.abs(k % W - w.x) < 0.56 && Math.abs(Math.floor(k / W) - w.y) < 0.56)) continue;
        p.lives--;
        p.safe = 2;
        p.out = p.lives <= 0;
        p.plan = null;
        events.push({ type: p.out ? 'out' : 'sneeze', id: p.id, by: c.by });
      }
    }
    s.clouds = s.clouds.filter((c) => c.left > 0);
    // New ones grow, and faster when it takes long.
    s.grow -= STEP;
    // After HURRY seconds they come out of the ground hissing, more and more of them.
    const late = s.time - HURRY;
    const most = s.level.balls + Math.max(0, Math.min(9, Math.floor(late / 5)));
    if (s.grow <= 0) { s.grow = late > 0 ? Math.max(0.35, 1.3 - late / 30) : s.level.wait; if (s.balls.length < most) sprout(s, late > 0 ? 2 : 3, late > 0 ? FUSE + 0.6 : 0); }
    if (late > 0 && late <= STEP) events.push({ type: 'hurry' });
    const left = s.people.filter((p) => !p.out);
    if (s.people[0].out) { s.over = 'lost'; events.push({ type: 'lost' }); } else if (left.length === 1) { s.over = 'won'; events.push({ type: 'won' }); }
    return events;
  }

  function walk(s, p, events) {
    if (p.safe > 0) p.safe -= STEP;
    if (p.rest > 0) { p.rest -= STEP; return; }
    if (p.skill !== undefined && p.cell === p.to) think(s, p);
    const wish = p.once >= 0 ? p.once : p.want;
    if (p.cell === p.to) {
      if (wish < 0) return;
      p.once = -1;
      p.d = wish;
      const n = next(p.cell, wish);
      if (n < 0 || s.grid[n]) return;
      const ball = ballAt(s, n);
      if (ball) { push(s, p, ball, wish, events); if (ball.d >= 0) ball.since = s.time; return; }
      p.to = n;
      p.f = 0;
    } else if (wish >= 0 && wish === (p.d + 2) % 4 && free(s, p.cell)) { // turning round on the way
      [p.cell, p.to] = [p.to, p.cell];
      p.f = 1 - p.f;
      p.d = wish;
      p.once = -1;
    }
    p.f += STEP * p.pace;
    if (p.f >= 1) { p.cell = p.to; p.f = 0; }
    else if (ballAt(s, p.to) && p.f < 0.5) { [p.cell, p.to] = [p.to, p.cell]; p.f = 1 - p.f; p.d = (p.d + 2) % 4; } // a ball came in the way
  }

  /* ---------- The others think ---------- */

  /** For every cell the seconds until a cloud is there, as far as one can see it coming. */
  function danger(s) {
    const map = new Map();
    const mark = (c, t) => { if (!map.has(c) || map.get(c) > t) map.set(c, t); };
    for (const c of s.clouds) for (const k of c.cells) mark(k, 0);
    for (const b of s.balls) {
      if (!b.fuse) continue;
      let end = b.to;
      if (b.d >= 0) { mark(b.to, 0.05); for (let n = next(end, b.d), t = 0.1; n >= 0 && !s.grid[n] && !ballAt(s, n); n = next(n, b.d), t += 1 / ROLL) { end = n; mark(n, t); } }
      for (const k of spread(s, end)) mark(k, b.fuse);
    }
    return map;
  }
  /** Ways from here to everywhere: Map cell -> { dist, first }. Goes round what will be dangerous on arrival. */
  function ways(s, from, bad, pace) {
    const map = new Map([[from, { dist: 0, first: -1 }]]);
    const list = [from];
    for (const c of list) {
      const { dist, first } = map.get(c);
      for (let d = 0; d < 4; d++) {
        const n = next(c, d);
        if (map.has(n) || !free(s, n)) continue;
        const t = bad.get(n);
        const when = (dist + 1) / pace;
        if (t !== undefined && when > t - 0.25 && dist - 1 < (t + CLOUD) * pace) continue;
        map.set(n, { dist: dist + 1, first: first < 0 ? d : first });
        list.push(n);
      }
    }
    return map;
  }
  /** What would happen if somebody stood at `from` and pushed `ball` in direction `d`: who would be hit, and how well. */
  function aim(s, p, ball, d) {
    let c = ball.cell;
    let value = 0;
    let far = 0;
    const foes = s.people.filter((o) => !o.out && o !== p && o.safe <= 0.4);
    for (let n = next(c, d); n >= 0 && !s.grid[n] && !ballAt(s, n); n = next(n, d)) {
      far++;
      c = n;
      for (const o of foes) if (o.cell === n || o.to === n) value = Math.max(value, 9 - far * 0.7);
    }
    const cells = spread(s, c);
    for (const o of foes) if (cells.includes(o.cell) || cells.includes(o.to)) value = Math.max(value, 3.2);
    return { value, end: c, far, cells };
  }
  /** Cells into which somebody else could push a ball just now. */
  function threats(s, p) {
    const set = new Set();
    for (const b of s.balls) {
      if (b.d >= 0) continue;
      for (let d = 0; d < 4; d++) {
        const stand = next(b.cell, (d + 2) % 4);
        if (stand < 0 || !s.people.some((o) => o !== p && !o.out && (o.cell === stand || o.to === stand))) continue;
        for (let n = next(b.cell, d); n >= 0 && !s.grid[n] && !ballAt(s, n); n = next(n, d)) set.add(n);
      }
    }
    return set;
  }
  function think(s, p) {
    const bad = danger(s);
    p.want = -1;
    // Who is not so clever notices late, and now and then does just anything.
    const late = (1 - p.skill) * 0.9;
    const here = bad.get(p.cell);
    const map = ways(s, p.cell, bad, p.pace);
    if (here !== undefined && here < FUSE - late) {
      let best = null;
      for (const [c, w] of map) { if (bad.has(c) || w.first < 0) continue; if (!best || w.dist < best.dist) best = w; }
      if (best) { p.want = best.first; return; }
      // Nowhere to go: perhaps a ball can be pushed away.
      for (let d = 0; d < 4; d++) { const b = ballAt(s, next(p.cell, d)); if (b && b.d < 0 && free(s, next(b.cell, d))) { p.want = d; return; } }
      return;
    }
    const watch = s.random() < p.skill ? threats(s, p) : new Set();
    if (watch.has(p.cell)) {
      let best = null;
      for (const [c, w] of map) if (w.first >= 0 && !watch.has(c) && !bad.has(c) && (!best || w.dist < best.dist)) best = w;
      if (best && best.dist < 3) { p.want = best.first; return; }
    }
    if (s.random() < (1 - p.skill) * 0.3) { p.rest = 0.15 + s.random() * 0.45; return; }
    const foes = s.people.filter((o) => !o.out && o !== p);
    let best = null;
    for (const b of s.balls) {
      if (b.d >= 0 || (b.fuse && b.fuse < 1)) continue;
      for (let d = 0; d < 4; d++) {
        const stand = next(b.cell, (d + 2) % 4);
        const w = map.get(stand);
        if (!w || bad.has(stand) || (watch.has(stand) && w.dist)) continue;
        const a = aim(s, p, b, d);
        if (!a.far || (a.cells.includes(stand) && a.far < 2)) continue;
        if (a.value && s.random() > 0.2 + p.skill * 0.8) continue;
        // Without anybody in the line it is still good to send one their way, after some waiting.
        const near = Math.min(...foes.map((o) => Math.abs(o.cell % W - a.end % W) + Math.abs(Math.floor(o.cell / W) - Math.floor(a.end / W))));
        const idle = Math.min(4, (s.time - p.pushed) * 0.8);
        const value = (a.value || idle - Math.min(near, 8) * 0.25) * (0.35 + p.skill * 0.65) + a.far * 0.12 - w.dist * 0.4 + s.random() * (1.2 - p.skill);
        if (!best || value > best.value) best = { value, d: w.dist ? w.first : d, hits: a.value };
      }
    }
    if (best && best.value > 0.4) { p.want = best.d; return; }
    // Otherwise stay near the balls, and out of the line of others.
    const goals = [...map].filter(([c, w]) => w.dist > 0 && w.dist < 7 && !bad.has(c));
    if (!goals.length) return;
    if (p.plan && p.plan !== p.cell && map.has(p.plan) && !bad.has(p.plan) && s.random() < 0.85) { p.want = map.get(p.plan).first; return; }
    p.plan = goals[Math.floor(s.random() * goals.length)][0];
    p.want = map.get(p.plan).first;
  }

  /** Plays a whole game in which the player is led by the computer, too. */
  function robot(level, seed, skill = 1) {
    const s = begin(level, rng(seed));
    s.people[0].skill = skill;
    while (!s.over && s.time < 240) step(s);
    return { over: s.over, time: s.time, lives: s.people[0].lives, left: s.people.filter((p) => !p.out).map((p) => p.id) };
  }

  const api = { W, H, STEP, FUSE, HURRY, REACH, reachOf, STONE, BUSH, DIRS, WHO, at, next, rng, roomy, createLevel, begin, step, where, spread, danger, robot, ballAt, free };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
