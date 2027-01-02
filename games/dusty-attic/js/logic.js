/*
 * The rules of Dusty Attic: a mouse blows soap bubbles down the corridors of a maze until all the dust is gone.
 * Every kind of dust moves in its own way, see MOVES; one kind cannot be seen for a while.
 *
 * Each cell knows its open sides, one bit per side: 1 up, 2 right, 4 down, 8 left. Directions are 0 up, 1 right,
 * 2 down, 3 left. Time goes in steps of STEP seconds.
 */
(function (root) {
  'use strict';

  const STEP = 1 / 60;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const PACE = 3.7; // cells a second, the mouse
  const BUBBLE = 9;
  const WAIT = 0.42; // between two bubbles
  const SEEN = 2.3; // how long the shy ones are seen, and how long not
  const HIDDEN = 3.2;
  const FOAM = 7;
  const back = (d) => (d + 2) % 4;

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- The maze ---------- */

  function next(m, cell, d) {
    if (!(m.open[cell] & (1 << d))) return -1;
    return cell + DIRS[d][0] + DIRS[d][1] * m.w;
  }
  const sides = (m, cell) => [0, 1, 2, 3].filter((d) => m.open[cell] & (1 << d));

  /** A maze without dead ends, so there is always a way out. */
  function maze(w, h, random, more) {
    const m = { w, h, open: new Array(w * h).fill(0) };
    const pick = (list) => list[Math.floor(random() * list.length)];
    const shut = (c) => [0, 1, 2, 3].filter((d) => { const x = c % w + DIRS[d][0]; const y = Math.floor(c / w) + DIRS[d][1]; return x >= 0 && y >= 0 && x < w && y < h && !(m.open[c] & (1 << d)); });
    const open = (c, d) => { const n = c + DIRS[d][0] + DIRS[d][1] * w; m.open[c] |= 1 << d; m.open[n] |= 1 << back(d); return n; };
    const seen = new Set([0]);
    const way = [0];
    while (way.length) {
      const c = way[way.length - 1];
      const list = shut(c).filter((d) => !seen.has(c + DIRS[d][0] + DIRS[d][1] * w));
      if (!list.length) { way.pop(); continue; }
      const n = open(c, pick(list));
      seen.add(n);
      way.push(n);
    }
    for (let c = 0; c < w * h; c++) if (sides(m, c).length < 2) { const list = shut(c); const on = list.filter((d) => m.open[c] & (1 << back(d))); open(c, pick(on.length ? on : list)); }
    for (let n = 0; n < more; n++) { const c = Math.floor(random() * w * h); const list = shut(c); if (list.length) open(c, pick(list)); }
    return m;
  }
  /** Steps from a cell to every other one. */
  function far(m, from) {
    const dist = new Array(m.open.length).fill(-1);
    dist[from] = 0;
    const list = [from];
    for (const c of list) for (let d = 0; d < 4; d++) { const n = next(m, c, d); if (n >= 0 && dist[n] < 0) { dist[n] = dist[c] + 1; list.push(n); } }
    return dist;
  }

  /* ---------- Levels ---------- */

  const COMES = { roller: 1, hugger: 2, hunter: 4, hopper: 6, shy: 8, heap: 11 };
  const NEW = { 1: 'Swipe to walk, tap to blow a bubble', 2: 'The green ones creep along the wall', 4: 'The violet ones come after you', 6: 'The ones with ears wait, and then they run', 8: 'The pale ones can’t be seen now and then', 11: 'The big heaps fall into two' };
  function createLevel(number) {
    const random = rng(number * 613 + 11);
    const hard = Math.min(1, (number - 1) / 32);
    const [w, h] = number < 4 ? [7, 8] : [8, 10];
    const m = maze(w, h, random, number < 4 ? 8 : 10);
    const start = (h - 1) * w + Math.floor(w / 2);
    const dist = far(m, start);
    const kinds = Object.keys(COMES).filter((k) => COMES[k] <= number);
    const fresh = Object.keys(COMES).find((k) => COMES[k] === number);
    const count = Math.round(3 + Math.min(number, 4) * 0.5 + hard * 5);
    const dust = [];
    const places = dist.map((d, c) => c).filter((c) => dist[c] >= 6);
    for (let i = 0; i < count; i++) {
      const kind = fresh && i < 2 ? fresh : kinds[Math.floor(random() * kinds.length)];
      if ((kind === 'heap' || kind === 'shy') && dust.filter((k) => k.kind === kind).length > 1) { i--; continue; }
      const [cell] = places.splice(Math.floor(random() * places.length), 1);
      dust.push({ kind, cell });
    }
    return { level: number, ...m, start, dust, lives: 3, pace: 0.74 + hard * 0.58, tip: NEW[number] || '' };
  }

  /* ---------- A game ---------- */

  function begin(level, random = Math.random) {
    const s = { level, random, time: 0, over: '', bubbles: [], soap: null, foam: 0, wait: 0, count: 1, dusted: 0, single: 0, dust: [],
      me: { cell: level.start, to: level.start, f: 0, d: 0, want: -1, once: -1, lives: level.lives, safe: 1.2, pace: PACE } };
    for (const k of level.dust) s.dust.push(speck(s, k.kind, k.cell));
    return s;
  }
  const PACES = { roller: 2.1, hugger: 2, hunter: 1.55, hopper: 5.6, shy: 1.55, heap: 1.1 };
  function speck(s, kind, cell, d) {
    const ways = sides(s.level, cell);
    return { id: s.count++, kind, cell, to: cell, f: 0, d: d === undefined ? ways[Math.floor(s.random() * ways.length)] : d, pace: PACES[kind] * s.level.pace, rest: 0.4 + s.random() * 0.8, clock: s.random() * SEEN, hits: kind === 'heap' ? 2 : 1, safe: 0 };
  }
  const where = (m, p) => ({ x: p.cell % m.w + (p.to % m.w - p.cell % m.w) * p.f, y: Math.floor(p.cell / m.w) + (Math.floor(p.to / m.w) - Math.floor(p.cell / m.w)) * p.f });
  const hidden = (k) => k.kind === 'shy' && k.clock > SEEN;

  /** How each kind chooses its way when it comes to a cell. Gives a direction, or -1 to wait. */
  const MOVES = {
    /** Straight on as long as it goes, then anywhere but back. */
    roller(s, k, ways) { return ways.includes(k.d) && s.random() < 0.9 ? k.d : other(s, k, ways); },
    /** Always a hand on the wall at its left. */
    hugger(s, k, ways) { return [3, 0, 1, 2].map((t) => (k.d + t) % 4).find((d) => ways.includes(d)); },
    /** After the mouse, but now and then it loses the trail. */
    hunter(s, k, ways) { if (s.random() < 0.22) return other(s, k, ways); const dist = s.trail; return ways.slice().sort((a, b) => dist[next(s.level, k.cell, a)] - dist[next(s.level, k.cell, b)])[0]; },
    /** Waits, looks where the mouse is, and runs straight on to the next wall. */
    hopper(s, k, ways) {
      if (k.runs && ways.includes(k.d)) return k.d;
      if (k.runs) { k.runs = false; k.rest = 1 + s.random() * 0.7; return -1; }
      k.runs = true;
      const seen = ways.find((d) => look(s.level, k.cell, d).includes(s.me.cell));
      return seen !== undefined ? seen : ways[Math.floor(s.random() * ways.length)];
    },
    /** Comes nearer when it can't be seen, and strolls about when it can. */
    shy(s, k, ways) { return hidden(k) ? MOVES.hunter(s, k, ways) : MOVES.roller(s, k, ways); },
    heap(s, k, ways) { return MOVES.hunter(s, k, ways); },
  };
  function other(s, k, ways) { const list = ways.filter((d) => d !== back(k.d)); return (list.length ? list : ways)[Math.floor(s.random() * (list.length || ways.length))]; }
  /** The cells one sees from here in a direction. */
  function look(m, cell, d) { const list = []; for (let n = next(m, cell, d); n >= 0 && list.length < 12; n = next(m, n, d)) list.push(n); return list; }

  /** Blows a bubble ahead, or one to every side with foam. */
  function blow(s, d = s.me.d) {
    if (s.over || s.wait > 0) return false;
    s.wait = WAIT;
    const { x, y } = where(s.level, s.me);
    for (const way of s.foam > 0 ? [0, 1, 2, 3] : [d]) s.bubbles.push({ id: s.count++, x, y, d: way, cell: s.me.f > 0.5 ? s.me.to : s.me.cell, big: s.foam > 0 });
    return true;
  }

  function walk(s, p) {
    p.f += STEP * p.pace;
    if (p.f >= 1) { p.cell = p.to; p.f = 0; return true; }
    return false;
  }
  function step(s, events = []) {
    if (s.over) return events;
    const m = s.level;
    const { me } = s;
    s.time += STEP;
    s.wait -= STEP;
    if (s.foam > 0) s.foam -= STEP;
    if (me.safe > 0) me.safe -= STEP;

    // The mouse
    const wish = me.once >= 0 ? me.once : me.want;
    if (me.cell === me.to) {
      if (wish >= 0) { me.d = wish; me.once = -1; const n = next(m, me.cell, wish); if (n >= 0) { me.to = n; me.f = 0; } }
    } else if (wish >= 0 && wish === back(me.d)) { [me.cell, me.to] = [me.to, me.cell]; me.f = 1 - me.f; me.d = wish; me.once = -1; }
    if (me.cell !== me.to) walk(s, me);
    const at = me.f > 0.5 ? me.to : me.cell;
    if (!s.trail || s.at !== at) { s.trail = far(m, at); s.at = at; }

    // The dust. The last one is in a hurry.
    // and after a while it comes by itself.
    const hurry = s.dust.length === 1 ? 1.25 : 1;
    s.single = s.dust.length === 1 ? s.single + STEP : 0;
    for (const k of s.dust) {
      if (k.safe > 0) k.safe -= STEP;
      if (k.kind === 'shy') { const was = hidden(k); k.clock = (k.clock + STEP) % (SEEN + HIDDEN); if (was !== hidden(k)) events.push({ type: was ? 'appear' : 'vanish', id: k.id }); }
      if (k.rest > 0) { k.rest -= STEP; continue; }
      if (k.cell === k.to) { const d = MOVES[s.single > 10 ? 'hunter' : k.kind](s, k, sides(m, k.cell)); if (d === undefined || d < 0) continue; k.d = d; k.to = next(m, k.cell, d); k.f = 0; }
      k.f += STEP * k.pace * hurry;
      if (k.f >= 1) { k.cell = k.to; k.f = 0; }
    }
    // Bubbles
    for (const b of s.bubbles.slice()) {
      const gone = () => s.bubbles.splice(s.bubbles.indexOf(b), 1);
      const [dx, dy] = DIRS[b.d];
      b.x += dx * STEP * BUBBLE;
      b.y += dy * STEP * BUBBLE;
      const x = b.cell % m.w;
      const y = Math.floor(b.cell / m.w);
      const ahead = (b.x - x) * dx + (b.y - y) * dy;
      const hit = s.dust.find((k) => { const w = where(m, k); return k.safe <= 0 && Math.hypot(w.x - b.x, w.y - b.y) < (k.kind === 'heap' ? 0.56 : 0.46); });
      if (hit) { gone(); clean(s, hit, b, events); continue; }
      if (ahead > 0.3) {
        const n = next(m, b.cell, b.d);
        if (n < 0) { gone(); events.push({ type: 'plop', x: b.x, y: b.y }); } else if (ahead > 0.5) b.cell = n;
      }
    }
    const w = where(m, me);
    if (s.soap !== null && Math.hypot(w.x - s.soap % m.w, w.y - Math.floor(s.soap / m.w)) < 0.5) { s.soap = null; s.foam = FOAM; events.push({ type: 'soap' }); }
    if (me.safe <= 0) {
      const met = s.dust.find((k) => { const o = where(m, k); return k.safe <= 0 && Math.hypot(o.x - w.x, o.y - w.y) < 0.55; });
      if (met) { me.lives--; me.safe = 2.2; events.push({ type: 'ouch', id: met.id }); if (me.lives <= 0) { s.over = 'lost'; events.push({ type: 'lost' }); } }
    }
    if (!s.dust.length && !s.over) { s.over = 'won'; events.push({ type: 'won' }); }
    return events;
  }
  function clean(s, k, b, events) {
    const o = where(s.level, k);
    k.hits--;
    s.dust.splice(s.dust.indexOf(k), 1);
    events.push({ type: 'clean', id: k.id, kind: k.kind, x: o.x, y: o.y });
    s.dusted++;
    const cell = k.f > 0.5 ? k.to : k.cell;
    if (k.kind === 'heap') {
      const ways = sides(s.level, cell);
      for (const d of [ways[0], ways[ways.length - 1]]) { const n = speck(s, 'roller', cell, d); n.safe = 0.35; n.rest = 0; s.dust.push(n); }
    }
    if (s.dusted % 4 === 0 && s.soap === null && s.dust.length > 1) { s.soap = cell; events.push({ type: 'drop', cell }); }
  }

  /* ---------- A mouse that plays alone ---------- */

  function think(s, skill = 1) {
    const m = s.level;
    const { me } = s;
    me.want = -1;
    const at = me.f > 0.5 ? me.to : me.cell;
    const seen = s.dust.filter((k) => !hidden(k));
    if (s.wait <= 0 && s.random() < 0.2 * skill) {
      for (let d = 0; d < 4; d++) {
        const line = look(m, at, d).slice(0, 7);
        if (me.cell !== me.to && d !== me.d && d !== back(me.d)) continue;
        if (seen.some((k) => line.includes(k.cell) && line.includes(k.to))) { me.d = d === back(me.d) && me.cell !== me.to ? (me.once = d) : d; blow(s, d); return; }
      }
    }
    if (me.cell !== me.to) { me.want = me.d; return; }
    const ways = sides(m, me.cell);
    const maps = seen.map((k) => far(m, k.f > 0.5 ? k.to : k.cell));
    let best = -1e9;
    for (const d of ways) {
      const n = next(m, me.cell, d);
      const close = Math.min(99, ...maps.map((f) => f[n]));
      // Near enough to shoot, but not within reach.
      const value = (close < 3 ? close * 4 - 12 : -close * 0.6) + (d === back(me.d) ? -0.8 : 0) + (s.soap !== null ? -far(m, n)[s.soap] * 0.3 : 0) + s.random() * 1.5;
      if (value > best) { best = value; me.want = d; }
    }
    const here = Math.min(99, ...maps.map((f) => f[me.cell]));
    if (here >= 3 && here < 5 && s.random() < 0.4) me.want = -1;
  }
  function robot(level, seed, skill = 1) {
    const s = begin(level, rng(seed));
    while (!s.over && s.time < 300) { think(s, skill); step(s); }
    return { over: s.over, time: s.time, lives: s.me.lives };
  }

  const api = { STEP, DIRS, SEEN, HIDDEN, COMES, MOVES, back, rng, maze, next, sides, far, look, createLevel, begin, speck, where, hidden, blow, step, think, robot };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
