/*
 * Rules of Mole Crew, without any drawing. The ground is a grid of W x H small cells. Moles come out of a hatch and walk
 * on until something stops them; the player gives some of them a job. Time runs in ticks, so the same jobs at the same
 * ticks always end the same way. Every level comes with a way that a program has found.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 90;
  const H = 108;
  const TICKS = 30; // in a second
  const [AIR, EARTH, STONE, WOOD, WATER] = [0, 1, 2, 3, 4];
  const DEEP = 34; // cells one can fall without an umbrella
  const TALL = 7;
  const JOBS = ['dig', 'tunnel', 'build', 'stop', 'umbrella'];
  const NAMES = { dig: 'Digger', tunnel: 'Tunneller', build: 'Builder', stop: 'Stopper', umbrella: 'Umbrella' };

  function rng(seed) {
    let s = seed | 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- Levels: storeys, one above the other, each with something in the way ---------- */

  function makeLevel(plan, seed) {
    // plan: letters from top to bottom. w wall, p pool, c closed end, s step up, h high drop, o open, W wall of stone with a gap to climb over
    const random = rng(seed * 7919 + plan.length * 131 + plan.charCodeAt(0));
    const cells = new Uint8Array(W * H);
    const box = (x0, y0, x1, y1, kind) => { for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) cells[y * W + x] = kind; };
    const things = [];
    const n = plan.length;
    const weights = [...plan].map((c) => (c === 'h' ? 1.65 : 1));
    const all = weights.reduce((a, b) => a + b, 0);
    const room = H - 10 - 8 * (n - 1);
    box(0, 0, 2, H - 1, STONE);
    box(W - 3, 0, W - 1, H - 1, STONE);
    let dir = random() < 0.5 ? 1 : -1;
    let top = 0;
    const floors = [];
    const from = { x: dir > 0 ? 12 : W - 13, y: 6, dir };
    let exit = null;
    [...plan].forEach((c, i) => {
      const last = i === n - 1;
      const high = Math.floor(Math.min(room / all, 24) * weights[i]);
      const floor = top + high; // first row of the floor
      const thick = 7;
      floors.push(floor);
      const X = (d) => (dir > 0 ? d : W - 1 - d); // distance from where they come in
      const bar = (d0, y0, d1, y1, kind) => box(Math.min(X(d0), X(d1)), y0, Math.max(X(d0), X(d1)), y1, kind);
      box(3, floor, W - 4, last ? H - 1 : floor + thick, EARTH);
      const hole = c === 'c' || last ? 0 : 13;
      if (hole) bar(W - 4 - hole, floor, W - 4, floor + thick, AIR);
      const at = 34 + Math.floor(random() * 14);
      if (c === 'w') bar(at, top, at + 7 + Math.floor(random() * 6), floor - 1, EARTH);
      if (c === 'p') { const wide = 11 + Math.floor(random() * 6); bar(at, floor, at + wide, floor + thick - 2, AIR); bar(at, floor + 2, at + wide, floor + thick - 2, WATER); if (last) bar(at, floor + 2, at + wide, floor + 9, WATER); }
      if (c === 's') { const up = 7 + Math.floor(random() * 4); bar(at, floor - up, last ? W - 4 : at + 20, floor - 1, EARTH); if (last) things.up = up; }
      if (c === 'c' && !last) bar(W - 16, floor - 3, W - 4, floor - 1, EARTH);
      // Bumps and stones, so that no storey is flat.
      for (let k = 0; k < 2; k++) { const d = 16 + Math.floor(random() * 58); if (c === 'p' && d > at - 9 && d < at + 22) continue; if (hole && d > W - 4 - hole - 9) continue; const base = c === 's' && d >= at ? floor : floor; if (c === 's' && d > at - 8 && (last || d < at + 24)) continue; bar(d, base - 2, d + 6, base - 1, EARTH); bar(d + 1, base - 3, d + 5, base - 3, random() < 0.5 ? EARTH : AIR); }
      if (random() < 0.6 && !last) { const d = 10 + Math.floor(random() * 60); bar(d, floor + 3, d + 8, floor + thick, c === 'c' ? EARTH : STONE); }
      if (last) { const d = W - 14; exit = { x: X(d), y: floor - 1 - (c === 's' ? things.up : 0) }; }
      top = floor + thick + 1;
      dir = -dir;
    });
    box(0, 0, W - 1, 1, STONE);
    // Everything around the door and the hatch is free.
    box(from.x - 4, 2, from.x + 4, from.y + 4, AIR);
    box(exit.x - 4, exit.y - 8, exit.x + 4, exit.y, AIR);
    return { cells, from, exit, plan, floors, rows: Math.min(H, floors[n - 1] + 10) };
  }

  /* ---------- Walking ---------- */

  function newGame(level) {
    return { cells: level.cells.slice(), tick: 0, out: 0, moles: [], jobs: { ...level.jobs }, home: 0, lost: 0, over: false, used: [], bell: false };
  }
  const solid = (s, x, y) => { if (x < 0 || x >= W) return true; if (y < 0) return false; if (y >= H) return false; const c = s.cells[y * W + x]; return c === EARTH || c === STONE || c === WOOD; };
  const active = (s) => s.moles.filter((m) => m.state !== 'home' && m.state !== 'lost');

  /** Whether a mole can take a job right now. */
  function can(level, s, m, job) {
    if (s.over || !m || m.state === 'home' || m.state === 'lost') return false;
    if (job === 'stop' && m.state === 'stop') return true; // may go on walking
    if (!s.jobs[job]) return false;
    if (job === 'umbrella') return !m.umbrella;
    if (!['walk', 'build', 'dig', 'tunnel'].includes(m.state) || m.state === job) return false;
    if (job === 'dig') return solid(s, m.x, m.y + 1);
    if (job === 'tunnel') return wallAhead(s, m, 5);
    if (job === 'stop') return solid(s, m.x, m.y + 1);
    return true;
  }
  function wallAhead(s, m, far) {
    for (let d = 1; d <= far; d++) if (solid(s, m.x + m.dir * d, m.y - 3) && m.x + m.dir * d >= 0 && m.x + m.dir * d < W) return true;
    return false;
  }
  function give(level, s, i, job) {
    const m = s.moles[i];
    if (!can(level, s, m, job)) return false;
    s.used.push([s.tick, i, job]);
    if (job === 'stop' && m.state === 'stop') { m.state = 'walk'; s.jobs.stop++; return true; }
    s.jobs[job]--;
    if (job === 'umbrella') m.umbrella = true; else { m.state = job; m.t = 0; m.n = 0; }
    return true;
  }

  function step(level, s, events = []) {
    if (s.over) return;
    if (s.out < level.moles && s.tick % level.every === 20) { s.moles.push({ x: level.from.x, y: level.from.y, dir: level.from.dir, state: 'fall', fell: 0, umbrella: false, t: 0, n: 0 }); s.out++; events.push({ type: 'out' }); }
    s.tick++;
    const stops = s.moles.filter((m) => m.state === 'stop');
    s.moles.forEach((m, i) => { if (m.state !== 'home' && m.state !== 'lost') move(level, s, m, i, stops, events); });
    const left = active(s);
    if (s.out >= level.moles && (!left.length || (s.bell && left.every((m) => m.state === 'stop'))) || s.tick > TICKS * 400) end(level, s, events);
  }
  function end(level, s, events) { for (const m of active(s)) { m.state = 'lost'; s.lost++; } s.over = true; events.push({ type: s.home >= level.need ? 'won' : 'missed' }); }

  function lose(s, m, why, events) { m.state = 'lost'; m.why = why; s.lost++; events.push({ type: 'lost', why, x: m.x, y: m.y }); }
  function move(level, s, m, i, stops, events) {
    if (m.y >= level.rows - 1) { lose(s, m, 'deep', events); return; }
    if (s.cells[m.y * W + m.x] === WATER) { lose(s, m, 'water', events); return; }
    if (m.state === 'fall') {
      const cells = m.umbrella && m.fell > 5 ? s.tick % 2 : 2;
      for (let k = 0; k < cells; k++) {
        if (solid(s, m.x, m.y + 1)) {
          if (m.fell > DEEP && !m.umbrella) { lose(s, m, 'bump', events); return; }
          m.state = 'walk';
          m.fell = 0;
          return;
        }
        m.y++;
        m.fell++;
        if (m.y >= level.rows - 1 || s.cells[m.y * W + m.x] === WATER) return;
      }
      return;
    }
    if (!solid(s, m.x, m.y + 1)) { m.state = 'fall'; m.fell = 0; return; }
    if (m.state === 'stop') return;
    m.t++;
    if (m.state === 'dig') {
      if (m.t % 5) return;
      let earth = false;
      for (let d = -3; d <= 3; d++) { const [x, y] = [m.x + d, m.y + 1]; if (x < 0 || x >= W || y >= H) continue; const c = y * W + x; if (s.cells[c] === STONE) { if (!d) { m.state = 'walk'; events.push({ type: 'clink', x: m.x, y: m.y }); return; } continue; } if (s.cells[c] === EARTH || s.cells[c] === WOOD) { s.cells[c] = AIR; earth = true; } }
      m.y++;
      events.push({ type: 'dig', x: m.x, y: m.y });
      if (!earth) m.state = 'walk';
      return;
    }
    if (m.state === 'tunnel') {
      if (m.t % 4) return;
      const x = m.x + m.dir;
      if (!wallAhead(s, m, 5)) { m.state = 'walk'; return; }
      for (let d = 0; d <= TALL; d++) if (x < 0 || x >= W || s.cells[(m.y - d) * W + x] === STONE) { m.state = 'walk'; m.dir = -m.dir; events.push({ type: 'clink', x: m.x, y: m.y }); return; }
      for (let d = 0; d <= TALL; d++) if (s.cells[(m.y - d) * W + x] !== WATER) s.cells[(m.y - d) * W + x] = AIR;
      m.x = x;
      events.push({ type: 'dig', x: m.x + m.dir * 3, y: m.y - 3 });
      return;
    }
    if (m.state === 'build') {
      if (m.t % 9) return;
      const ahead = [1, 2].some((d) => solid(s, m.x + m.dir * d, m.y - TALL) || solid(s, m.x + m.dir * d, m.y - 3));
      if (ahead || m.n >= 12) { m.state = 'walk'; if (ahead) m.dir = -m.dir; return; }
      for (let d = 1; d <= 4; d++) { const x = m.x + m.dir * d; if (x >= 0 && x < W && !solid(s, x, m.y)) s.cells[m.y * W + x] = WOOD; }
      m.x += m.dir * 2;
      m.y--;
      m.n++;
      events.push({ type: 'knock', x: m.x, y: m.y, n: m.n });
      if (m.n >= 12) m.state = 'walk';
      return;
    }
    if (Math.abs(m.x - level.exit.x) <= 1 && Math.abs(m.y - level.exit.y) <= 3) { m.state = 'home'; s.home++; events.push({ type: 'home', x: m.x, y: m.y }); return; }
    if (m.t % 2) return;
    if (stops.some((o) => { const d = (o.x - m.x) * m.dir; return d > 0 && d <= 5 && Math.abs(o.y - m.y) <= 6; })) { m.dir = -m.dir; return; }
    const x = m.x + m.dir;
    let y = m.y;
    if (solid(s, x, y)) { let up = 1; while (up <= 3 && solid(s, x, y - up)) up++; if (up > 3) { m.dir = -m.dir; return; } y -= up; }
    if (solid(s, x, y - 4) || solid(s, x, y - 5)) { m.dir = -m.dir; return; }
    let down = 0;
    while (down < 3 && !solid(s, x, y + 1)) { y++; down++; if (y >= H - 1) break; }
    m.x = x;
    m.y = y;
    if (!solid(s, x, y + 1)) { m.y -= down; m.state = 'fall'; m.fell = 0; }
  }

  /** Plays a list of jobs [tick, mole, job] to the end. */
  function play(level, jobs) {
    const s = newGame(level);
    let k = 0;
    while (!s.over) { while (k < jobs.length && jobs[k][0] <= s.tick) { give(level, s, jobs[k][1], jobs[k][2]); k++; } if (k >= jobs.length) s.bell = true; step(level, s); if (s.tick > 9000) break; }
    return s;
  }

  // storeys | seed | moles | needed | ticks between two of them | jobs | how many a program got home | how it did it: tick:mole:job
  const PLANS = [
    'wo|1|6|3|54|0 1 0 0 0|6|2318:0:1',
    'co|11|6|3|54|1 0 0 0 0|6|1191:5:0',
    'po|21|6|3|66|0 0 2 1 0|6|56:0:2',
    'so|31|6|3|66|0 0 2 1 0|6|190:0:2',
    'cw|41|6|3|54|1 1 0 0 0|6|2438:0:0',
    'oh|51|6|3|54|0 0 0 0 6|6|31:0:4 112:1:4 166:2:4 289:4:4 327:3:4 441:5:4',
    'ps|61|7|5|66|0 0 3 1 0|7|62:0:2 993:0:2 1159:0:2',
    'wp|71|7|5|66|0 1 2 1 0|7|323:0:1 573:0:2 605:1:2',
    'sw|81|7|5|66|0 1 2 1 0|7|179:0:2 420:0:2 831:2:1',
    'cs|91|7|5|66|1 0 2 1 0|7|2348:0:0',
    'wsw|101|7|5|66|0 2 2 1 0|7|1017:2:2 1998:4:1 2386:4:2 3080:0:3 3108:4:1 3695:0:3',
    'pwo|111|7|5|66|0 1 2 1 0|7|65:0:2 135:1:2 2079:5:1',
    'cho|121|8|5|54|1 0 0 0 8|8|154:0:4 242:2:4 449:1:4 582:5:4 639:3:4 646:7:4 989:6:0 1020:6:4 1045:4:4',
    'wps|131|8|5|66|0 1 3 1 0|8|1142:7:2 1443:0:3 1555:2:1 1688:0:3 1782:2:2 2181:2:2',
    'cwp|146|8|5|66|1 1 2 1 0|8|277:0:0 496:0:2',
    'sho|151|8|6|66|0 0 2 1 8|8|46:0:4 222:3:4 229:2:4 346:4:4 488:1:4 1219:0:2 1265:6:4 1325:7:4 1426:5:4 1713:5:2 1772:0:3 1777:0:3',
    'ppo|161|8|6|66|0 0 3 1 0|8|72:0:2 314:0:2 333:1:2',
    'ohwp|173|8|6|66|0 1 2 1 8|8|223:2:4 576:0:2 842:5:4 918:3:4 1924:0:1 2132:0:2',
    'cws|181|9|7|66|1 1 2 1 0|9|301:0:0 912:0:2',
    'osp|194|9|7|66|0 0 3 1 0|9|360:0:2 636:1:2 646:0:2 657:0:3 721:0:3',
    'wch|201|9|7|54|1 1 0 0 9|9|354:6:4 433:1:1 563:3:4 694:0:4 756:1:4 977:4:4 1050:5:4 1081:8:4 1553:2:0 1631:7:4',
    'spw|211|9|7|66|0 1 3 1 0|9|61:0:2 283:0:2 326:1:2 467:4:3 3538:4:3 4040:0:1',
    'ccs|221|9|7|66|2 0 2 1 0|9|246:2:0 1460:0:3 1623:4:0 3845:0:3',
    'ohps|231|9|7|66|0 0 3 1 9|9|459:0:2 690:4:4 993:6:2',
    'wcw|241|10|7|54|1 2 0 0 0|10|980:7:1 2116:8:0',
    'psw|252|10|7|66|0 1 3 1 0|10|79:0:2 2724:4:2 3572:0:1',
    'cwps|265|10|6|66|1 1 3 1 0|8|94:0:3 492:0:3 602:2:2 648:9:0 836:0:2 3388:0:2',
    'whp|271|10|7|66|0 1 2 1 10|10|21:0:4 147:1:4 155:2:4 370:0:2 447:4:4 468:3:4 493:5:4 534:7:4 575:8:4 588:6:4 626:1:1 757:9:4 1150:1:2',
    'cwcp|281|10|7|66|2 1 2 1 0|10|726:0:0 2632:4:0',
    'chps|291|10|7|66|1 0 3 1 10|10|125:0:0 490:0:2 546:0:4 1465:0:2',
  ];
  function read(text) {
    const [plan, seed, moles, need, every, jobs, home, way] = text.split('|');
    const level = makeLevel(plan, +seed);
    const counts = jobs.split(' ').map(Number);
    return Object.assign(level, { moles: +moles, need: +need, target: +home, every: +every, jobs: Object.fromEntries(JOBS.map((j, i) => [j, counts[i]])), way: way ? way.split(' ').map((w) => { const [t, i, j] = w.split(':'); return [+t, +i, JOBS[j]]; }) : [] });
  }
  const createLevel = (n) => ({ ...read(PLANS[(n - 1) % PLANS.length]), level: n });

  return { W, H, TICKS, AIR, EARTH, STONE, WOOD, WATER, DEEP, TALL, JOBS, NAMES, makeLevel, newGame, solid, active, can, give, step, play, read, createLevel, PLANS };
});
