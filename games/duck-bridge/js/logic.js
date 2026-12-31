/*
 * Rules of Duck Bridge, without any drawing. A bridge is a list of beams between points of a grid: [x1, y1, x2, y2, kind],
 * y goes up. The walk is played with small springs, in fixed steps, so the same bridge always ends the same way.
 * Planks carry the ducks, struts only hold, ropes hold when pulled but are long and strong.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [PLANK, STRUT, ROPE] = [0, 1, 2];
  // price per length, longest, mass per length, how much it takes when pulled and when pushed
  const KINDS = [
    { name: 'Plank', price: 6, longest: 2.25, mass: 0.045, pull: 12, push: 12 },
    { name: 'Strut', price: 4, longest: 2.25, mass: 0.028, pull: 12, push: 12 },
    { name: 'Rope', price: 2, longest: 5.1, mass: 0.008, pull: 14, push: 0 },
  ];
  const STEP = 1 / 60;
  const FINE = 36; // small steps in each step
  const STIFF = 2600;
  const PULL = 5; // gravity
  const WATER = -3.4;
  const PACE = 1.15; // how fast they walk
  const WALKERS = {
    duckling: { weight: 0.42, size: 0.75, gap: 0.8 },
    duck: { weight: 0.95, size: 1.15, gap: 1.2 },
    barrow: { weight: 1.7, size: 1.25, gap: 1.5 }, // a mole with a wheelbarrow full of pumpkins
  };

  const lengthOf = (b) => Math.hypot(b[2] - b[0], b[3] - b[1]);
  const priceOf = (b) => Math.round(KINDS[b[4]].price * lengthOf(b));
  const cost = (beams) => beams.reduce((n, b) => n + priceOf(b), 0);
  const same = (a, b) => (a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3]) || (a[0] === b[2] && a[1] === b[3] && a[2] === b[0] && a[3] === b[1]);
  const isAnchor = (level, x, y) => level.anchors.some(([a, b]) => a === x && b === y);
  /** Whether a point lies in the open, not inside a bank or a rock. */
  const open = (level, x, y) => y >= -3 && y <= 4 && ((x > 0 && x < level.gap) || isAnchor(level, x, y) || (y > (x <= 0 ? 0 : level.rise) && x >= -1 && x <= level.gap + 1)) && !level.rocks.some((r) => x > r.x - r.w / 2 && x < r.x + r.w / 2 && y < r.top);
  function allowed(level, beams, b) {
    if (b[0] === b[2] && b[1] === b[3]) return 'nothing';
    if (lengthOf(b) > KINDS[b[4]].longest) return 'long';
    if (!open(level, b[0], b[1]) || !open(level, b[2], b[3])) return 'ground';
    if (b[4] === PLANK && Math.abs(b[3] - b[1]) > Math.abs(b[2] - b[0])) return 'steep';
    if (b[4] === PLANK && Math.min(b[1], b[3]) < Math.min(0, level.rise)) return 'low'; // they won’t walk down to the water
    if (beams.some((c) => same(b, c))) return 'there';
    return '';
  }

  /* ---------- The walk ---------- */

  function build(level, beams) {
    const points = new Map();
    const nodes = [];
    const at = (x, y) => {
      const key = `${x},${y}`;
      if (!points.has(key)) { points.set(key, nodes.length); nodes.push({ x, y, homeX: x, homeY: y, vx: 0, vy: 0, fx: 0, fy: 0, mass: 0.035, fixed: isAnchor(level, x, y) }); }
      return points.get(key);
    };
    const sticks = beams.map((b) => {
      const [i, j] = [at(b[0], b[1]), at(b[2], b[3])];
      const [p, q] = b[0] <= b[2] ? [i, j] : [j, i];
      const size = lengthOf(b);
      nodes[i].mass += (KINDS[b[4]].mass * size) / 2;
      nodes[j].mass += (KINDS[b[4]].mass * size) / 2;
      return { a: p, b: q, size, kind: b[4], stress: 0, worst: 0, broken: false };
    });
    let back = 0;
    const walkers = level.walkers.map((name) => { const w = { name, x: -1.2 - back, y: 0, vy: 0, wet: false, home: false }; back += WALKERS[name].gap; return w; });
    return { nodes, sticks, walkers, clock: 0, settle: 0.8, over: false, won: false, broken: 0 };
  }
  const heightOf = (level, x) => (x <= 0 ? 0 : x >= level.gap ? level.rise : null);
  function step(level, s, events = []) {
    if (s.over) return;
    const dt = STEP / FINE;
    for (let n = 0; n < FINE; n++) {
      for (const p of s.nodes) { p.fx = 0; p.fy = -PULL * p.mass; }
      for (const w of s.walkers) {
        if (w.on === undefined || w.on === null) continue;
        const k = s.sticks[w.on];
        const [a, b] = [s.nodes[k.a], s.nodes[k.b]];
        const t = Math.max(0, Math.min(1, (w.x - a.x) / (b.x - a.x || 1)));
        const load = PULL * WALKERS[w.name].weight;
        a.fy -= load * (1 - t);
        b.fy -= load * t;
      }
      for (const k of s.sticks) {
        if (k.broken) continue;
        const [a, b] = [s.nodes[k.a], s.nodes[k.b]];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const now = Math.hypot(dx, dy) || 1e-6;
        let f = (STIFF / k.size) * (now - k.size);
        const speed = ((b.vx - a.vx) * dx + (b.vy - a.vy) * dy) / now;
        if (k.kind === ROPE && f < 0) { k.force = 0; continue; }
        k.force = f;
        f += speed * 5;
        a.fx += (f * dx) / now; a.fy += (f * dy) / now;
        b.fx -= (f * dx) / now; b.fy -= (f * dy) / now;
      }
      for (const p of s.nodes) {
        if (p.fixed) continue;
        p.vx += (p.fx / p.mass) * dt; p.vy += (p.fy / p.mass) * dt;
        const calm = 1 - 1.6 * dt;
        p.vx *= calm; p.vy *= calm;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
    }
    s.clock += STEP;
    // A joint that has moved too far comes apart, so a bridge can't fold over and still be one.
    const torn = s.nodes.map((p) => Math.hypot(p.x - p.homeX, p.y - p.homeY) > 0.5);
    for (let i = 0; i < s.sticks.length; i++) {
      const k = s.sticks[i];
      if (k.broken) continue;
      const kind = KINDS[k.kind];
      const strain = k.force > 0 ? k.force / kind.pull : -k.force / (kind.push || 1);
      k.stress += (strain - k.stress) * 0.35;
      k.pulled = k.force > 0;
      if (s.clock > 0.5) k.worst = Math.max(k.worst, k.stress);
      if ((k.stress > 1 && s.clock > 0.25) || torn[k.a] || torn[k.b]) { k.broken = true; s.broken++; const [a, b] = [s.nodes[k.a], s.nodes[k.b]]; events.push({ type: 'crack', i, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); }
    }
    if (s.clock > s.settle) for (const w of s.walkers) walk(level, s, w, events);
    if (s.walkers.every((w) => w.home)) { s.over = true; s.won = true; events.push({ type: 'won' }); } else if (s.walkers.some((w) => w.wet) && s.walkers.every((w) => w.home || w.wet || w.x <= 0)) { s.lost = (s.lost || 0) + STEP; if (s.lost > 1) { s.over = true; events.push({ type: 'lost' }); } }
    if (s.clock > 60) { s.over = true; events.push({ type: 'lost' }); }
  }
  function walk(level, s, w, events) {
    if (w.home) { w.x += PACE * STEP; return; }
    if (w.wet) { w.y = WATER + Math.sin(s.clock * 3 + w.x) * 0.05; return; }
    const wait = s.walkers.some((o) => o.wet);
    const land = heightOf(level, w.x);
    if (w.falling) {
      w.vy -= PULL * STEP;
      w.y += w.vy * STEP;
      if (w.y < WATER) { w.wet = true; w.y = WATER; events.push({ type: 'splash', x: w.x, y: w.y }); }
      return;
    }
    if (land !== null && w.x <= 0 && wait) { w.on = null; return; } // nobody follows into the water
    const x = w.x + PACE * STEP;
    w.on = null;
    let best = heightOf(level, x);
    if (best === null) {
      best = -99;
      s.sticks.forEach((k, i) => {
        if (k.broken || k.kind !== PLANK) return;
        const [a, b] = [s.nodes[k.a], s.nodes[k.b]];
        const [l, r] = a.x < b.x ? [a, b] : [b, a];
        if (x < l.x - 0.02 || x > r.x + 0.02) return;
        const y = l.y + ((r.y - l.y) * (x - l.x)) / (r.x - l.x || 1);
        if (Math.abs(y - w.y) < 0.45 && y > best) { best = y; w.on = i; }
      });
      if (best < -90) { w.falling = true; w.x = x; w.vy = 0; events.push({ type: 'fall', x: w.x, y: w.y }); return; }
    } else if (Math.abs(best - w.y) > 0.5) { w.falling = true; return; }
    w.x = x;
    w.y = best;
    if (w.x > level.gap + 0.4) { w.home = true; w.on = null; events.push({ type: 'home', x: w.x, y: w.y }); }
  }
  /** Plays the whole walk at once. */
  function test(level, beams) {
    const s = build(level, beams);
    for (let i = 0; i < 4000 && !s.over; i++) { step(level, s); if (s.broken) return { won: false, s }; }
    return { won: s.won, s };
  }

  /* ---------- Levels: gap, height of the right bank, rocks x:width:top, more anchors x:y, walkers, price and bridge ---------- */

  const PLANS = [
    '2|0|||d|0,0,2,0,0',
    '4|0|2:1:0||dd|0,0,2,0,0 2,0,4,0,0',
    '4|0|||dd|0,0,2,0,0 2,0,4,0,0 4,-1,2,0,1',
    '4|0|2:1:-1||ddd|0,0,2,0,0 2,0,4,0,0 0,-1,2,0,1 4,-1,2,0,1',
    '5|0|||ddd|0,0,2,0,0 2,0,3,0,0 3,0,5,0,0 0,-1,2,0,1 5,-1,3,0,1',
    '6|0||3:3|dd|0,0,1,0,0 1,0,3,1,0 3,1,5,0,0 5,0,6,0,0 3,3,3,1,2',
    '5|1|||dd|0,0,2,0,0 2,0,3,0,0 3,0,5,1,0',
    '6|0|3:1:-2||ddd|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 3,-2,2,0,1 3,-2,4,0,1',
    '6|0|||ddd|0,0,2,1,0 2,1,4,0,0 4,0,5,0,0 5,0,6,0,0 2,1,3,2,1 4,0,3,2,2 3,2,5,1,1 4,0,5,1,2 5,0,5,1,1 6,-1,5,0,1',
    '7|0||3:3|ddd|0,0,2,0,0 2,0,4,1,0 4,1,6,0,0 6,0,7,0,0 3,3,4,1,2',
    '6|0|||ddD|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 0,0,2,-2,2 2,0,2,-2,1 2,-2,3,-2,2 3,-2,4,-2,2 4,0,4,-2,1 6,0,4,-2,2 2,0,0,-1,2',
    '6|-1|2:1:-1||ddD|0,0,2,0,0 2,0,3,0,0 3,0,5,0,0 5,0,6,-1,0 2,-1,2,0,1 2,-1,3,0,1',
    '7|0|||ddd|0,0,2,0,0 2,0,3,1,0 3,1,5,0,0 5,0,7,0,0 2,0,2,1,2 3,1,2,1,1 5,0,4,1,1 4,1,5,1,1 5,0,5,1,2 7,0,5,1,1 0,0,2,1,1 7,-1,5,0,1 2,1,4,1,1',
    '8|0||3:3 5:3|ddD|0,0,2,0,0 2,0,4,1,0 4,1,6,0,0 6,0,8,0,0 5,3,2,0,2 5,3,6,0,2',
    '8|0|4:1:-1||ddD|0,0,1,0,0 1,0,3,0,0 3,0,5,0,0 5,0,7,0,0 7,0,8,0,0 0,-2,1,0,1 8,-2,7,0,1 4,-1,3,0,1 4,-1,5,0,1',
    '7|1||4:4|ddD|0,0,2,0,0 2,0,4,1,0 4,1,6,1,0 6,1,7,1,0 4,4,2,0,2 4,4,4,1,2',
    '8|0|||ddd|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 6,0,8,0,0 0,0,1,-1,2 2,0,1,-1,1 1,-1,3,-2,2 3,-2,4,-2,2 4,0,4,-2,1 6,0,4,-2,2 6,0,7,-1,1 8,0,7,-1,2 0,-2,1,-1,1 8,-2,7,-1,1',
    '6|0|||b|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 0,0,1,-2,2 2,0,1,-2,1 2,0,4,-2,2 4,0,4,-2,1 4,-2,6,-1,2 0,-2,1,-2,1',
    '9|0|3:1:-1 6:1:-1||DdD|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 6,0,8,0,0 8,0,9,0,0 9,-1,8,0,1 3,-1,2,0,1 3,-1,4,0,1 6,-1,6,0,1',
    '8|1|5:1:-2|3:4|dDd|0,0,2,1,0 2,1,4,0,0 4,0,6,0,0 6,0,8,1,0 8,-1,6,0,1 3,4,4,0,2',
    '7|0|||DD|0,0,1,0,0 1,0,3,0,0 3,0,5,0,0 5,0,7,0,0 1,0,2,-1,2 3,0,2,-1,1 5,0,6,-1,1 7,0,6,-1,2 0,-2,2,-1,1 7,-2,6,-1,1 0,-2,1,0,1',
    '8|0||4:4|bd|0,0,2,1,0 2,1,4,0,0 4,0,6,0,0 6,0,8,0,0 4,4,4,0,2 4,4,6,0,2',
    '9|0|5:1:0||ddD|0,0,1,0,0 1,0,3,0,0 3,0,5,0,0 5,0,7,0,0 7,0,9,0,0 1,0,2,-1,2 3,0,2,-1,1 5,0,4,0,2 4,0,6,0,1 5,0,6,0,2 7,0,8,-1,1 9,-1,8,-1,2 0,-2,2,-1,1 9,-2,8,-1,1 0,-2,1,0,1',
    '9|0||3:3 6:3|ddb|0,0,2,0,0 2,0,3,1,0 3,1,5,0,0 5,0,7,0,0 7,0,9,0,0 3,3,2,0,2 6,3,5,0,2 6,3,7,0,2',
    '8|-1||2:3|dddD|0,0,1,-1,0 1,-1,3,0,0 3,0,5,-1,0 5,-1,7,-1,0 7,-1,8,-1,0 8,-2,7,-1,1 2,3,3,0,2 2,3,5,-1,2',
    '9|0|4:1:-2||Dddd|0,0,2,0,0 2,0,4,0,0 4,0,6,1,0 6,1,8,0,0 8,0,9,0,0 2,0,4,1,2 4,0,4,1,1 4,1,5,1,2 6,1,5,1,2 0,-1,2,0,1 9,-2,8,0,1 4,-2,4,0,1',
    '8|0|||ddD|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 6,0,8,0,0 2,0,2,-1,1 2,-1,3,-1,1 2,0,3,-1,2 4,0,3,-1,1 4,0,6,-1,1 6,0,6,-1,2 6,-1,7,-1,1 6,0,7,-1,1 8,0,7,-1,2 0,-1,2,-1,2 8,-1,7,-1,1 0,-2,2,-1,1 8,-2,7,-1,1 0,-1,2,0,1',
    '10|0|5:1:-1|2:3 8:3|bD|0,0,2,0,0 2,0,4,0,0 4,0,6,1,0 6,1,8,0,0 8,0,10,0,0 5,-1,4,0,1 2,3,2,0,2 8,3,6,1,2 8,3,8,0,2',
    '9|1|3:1:0||ddD|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 6,0,7,0,0 7,0,9,1,0 0,0,2,-1,2 2,0,2,-1,1 4,0,5,-1,1 6,0,5,-1,1 5,-1,7,-1,2 6,0,7,-1,1 7,-1,8,-1,2 7,0,8,-1,1 9,1,8,-1,2 3,0,2,-1,2 3,0,5,-1,2',
    '10|0||3:4 7:4|DDD|0,0,2,1,0 2,1,4,0,0 4,0,6,0,0 6,0,8,0,0 8,0,10,0,0 3,4,4,0,2 3,4,6,0,2 7,4,8,0,2',
    '9|0|||ddd|0,0,1,0,0 1,0,3,0,0 3,0,5,0,0 5,0,7,0,0 7,0,9,0,0 1,0,0,-1,1 3,0,2,-1,1 3,0,5,-1,2 5,-1,6,-1,2 5,0,6,-1,1 7,0,6,-1,2 7,0,8,-1,1 0,0,2,-1,2 9,-1,8,-1,2 0,-2,2,-1,1 9,-2,8,-1,1',
    '10|0|3:1:-2 7:1:-2||bdd|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 6,0,8,0,0 8,0,10,0,0 3,-2,2,0,1 3,-2,4,0,1 7,-2,6,0,1 7,-2,8,0,1',
    '9|-1|6:1:-1|3:3|bD|0,0,1,-1,0 1,-1,3,0,0 3,0,5,0,0 5,0,7,0,0 7,0,9,-1,0 6,-1,7,0,1 3,3,3,0,2 3,3,5,0,2',
    '10|0||5:4|dDd|0,0,1,0,0 1,0,3,1,0 3,1,5,1,0 5,1,7,1,0 7,1,9,0,0 9,0,10,0,0 5,4,3,1,2 5,4,5,1,2 5,4,7,1,2',
    '8|0|||b|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 6,0,8,0,0 0,0,1,-2,2 2,0,1,-2,1 2,0,3,-1,2 3,-1,4,-2,2 4,0,4,-2,1 6,0,4,-2,2 6,0,7,-1,1 8,-1,7,-1,2 0,-2,1,-2,1 8,-2,7,-1,1 8,-1,6,0,1',
    '10|1|5:1:-1|7:4|Ddb|0,0,2,0,0 2,0,4,0,0 4,0,6,1,0 6,1,8,1,0 8,1,10,1,0 2,0,2,-2,1 2,-2,3,-2,2 7,-2,8,-2,2 0,-1,2,-2,2 10,-1,8,-2,2 5,-1,3,-2,2 5,-1,7,-2,2 7,4,4,0,2 7,4,6,1,2 7,4,8,1,2',
    '9|0|||ddD|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 6,0,7,0,0 7,0,9,0,0 0,0,2,-1,2 2,0,2,-1,1 2,0,3,-1,2 4,0,3,-1,1 3,-1,4,-1,2 6,0,4,-1,1 4,-1,6,-1,2 6,0,6,-1,1 7,0,6,-1,2 7,0,8,-2,1 9,0,8,-2,2 0,-2,2,-1,1 9,-2,8,-2,1',
    '10|0|4:1:-1||bD|0,0,1,0,0 1,0,3,0,0 3,0,5,0,0 5,0,7,0,0 7,0,8,0,0 8,0,10,0,0 1,0,0,-2,1 3,0,3,-2,1 5,0,6,-2,1 7,0,6,-2,1 6,-2,7,-2,2 7,0,7,-2,1 8,0,7,-2,2 7,-2,8,-2,2 8,0,8,-2,1 10,0,8,-2,2 0,-1,3,-2,2 4,-1,3,-2,2 4,-1,6,-2,2 4,-1,5,0,1',
    '10|0||2:3 5:4 8:3|bbb|0,0,2,1,0 2,1,4,1,0 4,1,6,0,0 6,0,7,1,0 7,1,8,0,0 8,0,10,0,0 2,3,2,1,2 2,3,6,0,2 5,4,4,1,2 8,3,6,0,2 8,3,8,0,2',
    '10|0|||ddD|0,0,2,0,0 2,0,4,0,0 4,0,6,0,0 6,0,8,0,0 8,0,10,0,0 0,0,1,-2,2 2,0,1,-2,1 2,0,3,-1,2 3,-1,5,-2,2 4,0,5,-2,1 6,0,5,-2,1 5,-2,7,-1,2 8,0,7,-1,2 8,0,9,-2,1 10,-1,9,-2,2 0,-2,1,-2,1 10,-2,9,-2,1 10,-1,8,0,1',
  ];
  function makeLevel(gap, rise, rocks, hooks, walkers) {
    const anchors = [[0, 0], [gap, rise]];
    for (const y of [-1, -2]) { anchors.push([0, y]); anchors.push([gap, rise + y]); }
    for (const r of rocks) { anchors.push([r.x, r.top]); }
    for (const h of hooks) anchors.push(h);
    return { gap, rise, rocks, hooks, anchors, walkers };
  }
  const LETTERS = { d: 'duckling', D: 'duck', b: 'barrow' };
  function read(plan) {
    const [gap, rise, rocks, hooks, walkers, bridge] = plan.split('|');
    const pairs = (text) => (text ? text.split(' ').map((p) => p.split(':').map(Number)) : []);
    const level = makeLevel(+gap, +rise, pairs(rocks).map(([x, w, top]) => ({ x, w, top })), pairs(hooks), [...walkers].map((l) => LETTERS[l]));
    level.best = bridge ? bridge.split(' ').map((b) => b.split(',').map(Number)) : [];
    level.target = cost(level.best);
    return level;
  }
  const createLevel = (n) => ({ ...read(PLANS[(n - 1) % PLANS.length]), level: n });
  const LEVELS = () => PLANS.length;

  return { PLANK, STRUT, ROPE, KINDS, STEP, WATER, WALKERS, LEVELS, lengthOf, priceOf, cost, same, isAnchor, open, allowed, build, step, heightOf, test, makeLevel, read, createLevel };
});
