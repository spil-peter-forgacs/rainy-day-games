/*
 * Rules of Rainbow Tunnel: a wall of balls comes towards the player through a tunnel. x goes right, y up, z towards the
 * player; one unit is one ball. The balls lie like oranges in a box: layers of COLS by ROWS, every second one moved by
 * half a ball and one smaller, so every ball touches up to twelve others. layers[0] is the nearest; layer k lies at
 * z = front - k * DEEP. A level has only so many layers, the endless modes have no end. Balls that no longer hang together with the last layer fall down.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [COLS, ROWS] = [5, 6];
  const DEEP = Math.SQRT1_2;
  const NONE = -1;
  const SUN = 9;
  const MANY = 9; // layers that are kept
  const START = -9; // z of the nearest layer at the beginning
  const LIMIT = 0; // when a ball is here it is over
  const SHOOTER = [0, -1.62, 3.4];
  const SPEED = 30;
  const TOUCH = 0.9;
  const WAIT = 0.25;
  const MODES = [
    { name: 'Easy', colors: 4, full: 0.5, pace: 0.16, more: 0.0009 },
    { name: 'Lively', colors: 5, full: 0.56, pace: 0.19, more: 0.0011 },
    { name: 'Wild', colors: 6, full: 0.6, pace: 0.21, more: 0.0013 },
  ];

  /** What a level is made of; `layers` counts all that will come. */
  const levelOf = (n) => ({
    colors: n < 4 ? 3 : n < 16 ? 4 : n < 36 ? 5 : 6, full: Math.min(0.6, 0.4 + n * 0.006), layers: Math.min(34, 5 + Math.floor(n * 0.7)),
    pace: Math.min(0.2, 0.13 + n * 0.0016), more: 0, sun: n < 5 ? 0 : 0.03,
  });
  const shapeOf = (s) => (s.level ? levelOf(s.level) : MODES[s.mode]);
  /** Whether no more layers will come. */
  const allOut = (s) => s.level > 0 && s.left <= 0;

  function roll(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const sizeOf = (odd) => (odd ? [COLS - 1, ROWS - 1] : [COLS, ROWS]);
  /** Where place i of layer k is. */
  function at(s, k, i) {
    const { odd } = s.layers[k];
    const [w, h] = sizeOf(odd);
    return [(i % w) - (w - 1) / 2, Math.floor(i / w) - (h - 1) / 2, s.front - k * DEEP];
  }
  function around(s, k, i) {
    const layer = s.layers[k];
    const [w, h] = sizeOf(layer.odd);
    const [x, y] = [i % w, Math.floor(i / w)];
    const list = [];
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h) list.push([k, i + a + b * w]);
    const [p, q] = sizeOf(!layer.odd);
    const d = layer.odd ? [0, 1] : [-1, 0];
    for (const other of [k - 1, k + 1]) if (s.layers[other]) for (const a of d) for (const b of d) if (x + a >= 0 && x + a < p && y + b >= 0 && y + b < q) list.push([other, x + a + (y + b) * p]);
    return list;
  }
  const get = (s, [k, i]) => s.layers[k].cells[i];

  function addLayer(s) {
    const { colors, full, sun = s.added > 5 ? 0.03 : 0 } = shapeOf(s);
    if (s.level) s.left--;
    const odd = s.layers.length ? !s.layers[s.layers.length - 1].odd : false;
    const [w, h] = sizeOf(odd);
    const layer = { odd, cells: new Array(w * h).fill(NONE) };
    s.layers.push(layer);
    s.added++;
    const k = s.layers.length - 1;
    for (let i = 0; i < w * h; i++) {
      if (roll(s) > full) continue;
      const near = around(s, k, i).map((c) => get(s, c)).filter((v) => v >= 0 && v < colors);
      layer.cells[i] = sun && roll(s) < sun ? SUN : near.length && roll(s) < 0.3 ? near[Math.floor(roll(s) * near.length)] : Math.floor(roll(s) * colors);
    }
  }

  /** An endless game in one of the modes, or level `level`, which is the same for everybody. */
  function newGame(mode, seed, level = 0) {
    const s = { mode, level, left: level ? levelOf(level).layers : 0, won: false, seed: seed | 0, layers: [], front: START, added: 0, score: 0, burst: 0, chain: 0, ball: null, now: 0, next: 0, wait: 0, lift: 0, over: false };
    while (s.layers.length < MANY && !allOut(s)) addLayer(s);
    drop(s);
    s.now = draw(s);
    s.next = draw(s);
    return s;
  }
  /** Colours on the front, where one can reach them. */
  function colours(s) { const set = new Set(); s.layers.slice(0, 4).forEach((l) => l.cells.forEach((v) => { if (v >= 0 && v !== SUN) set.add(v); })); return [...set].sort(); }
  function draw(s) { const can = colours(s); const list = can.length ? can : [0, 1, 2]; return list[Math.floor(roll(s) * list.length)]; }

  /** Units per second towards the player; quick while the wall is far away. */
  const pace = (s) => (shapeOf(s).pace + s.added * shapeOf(s).more) * (s.front < -8 ? 9 : s.front < -5.5 ? 2 : 1);

  /** Takes away what does not hang together with the last layer, and gives the list. */
  function drop(s) {
    const last = s.layers.length - 1;
    const key = ([k, i]) => k * 100 + i;
    const list = [];
    s.layers[last].cells.forEach((v, i) => { if (v !== NONE) list.push([last, i]); });
    const seen = new Set(list.map(key));
    for (const c of list) for (const n of around(s, ...c)) if (get(s, n) !== NONE && !seen.has(key(n))) { seen.add(key(n)); list.push(n); }
    const out = [];
    s.layers.forEach((l, k) => l.cells.forEach((v, i) => { if (v !== NONE && !seen.has(k * 100 + i)) out.push([k, i]); }));
    const gone = out.map((c) => [...at(s, ...c), get(s, c)]);
    for (const [k, i] of out) s.layers[k].cells[i] = NONE;
    return gone;
  }

  function group(s, start) {
    const color = get(s, start);
    const list = [start];
    const seen = new Set([start[0] * 100 + start[1]]);
    for (const c of list) for (const n of around(s, ...c)) if (get(s, n) === color && !seen.has(n[0] * 100 + n[1])) { seen.add(n[0] * 100 + n[1]); list.push(n); }
    return list;
  }

  /** Follows a shot in direction d (length 1) until it touches a ball: { spot: [k, i], point, far } or null. */
  function trace(s, d) {
    let best = Infinity;
    let hit = null;
    s.layers.forEach((l, k) => l.cells.forEach((v, i) => {
      if (v === NONE) return;
      const p = at(s, k, i).map((q, j) => q - SHOOTER[j]);
      const along = p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
      if (along <= 0) return;
      const off = p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - along * along;
      if (off >= TOUCH * TOUCH) return;
      const far = along - Math.sqrt(TOUCH * TOUCH - off);
      if (far < best) { best = far; hit = [k, i]; }
    }));
    if (!hit) return null;
    const point = SHOOTER.map((q, j) => q + d[j] * best);
    let near = Infinity;
    let spot = null;
    for (const c of around(s, ...hit)) {
      if (get(s, c) !== NONE) continue;
      const p = at(s, ...c);
      const e = (p[0] - point[0]) ** 2 + (p[1] - point[1]) ** 2 + (p[2] - point[2]) ** 2;
      if (e < near) { near = e; spot = c; }
    }
    // Nothing free round it in the nearest layer: a new one in front.
    return spot && { spot, point, far: best };
  }
  /** Before a shot there is always an empty layer in front, so that a ball can stay there. */
  function openFront(s) {
    if (s.layers[0].cells.every((v) => v === NONE) || s.front + DEEP > LIMIT + DEEP) return;
    const odd = !s.layers[0].odd;
    const [w, h] = sizeOf(odd);
    s.layers.unshift({ odd, cells: new Array(w * h).fill(NONE) });
    s.front += DEEP;
  }
  const nearest = (s) => { const k = s.layers.findIndex((l) => l.cells.some((v) => v !== NONE)); return k < 0 ? -99 : s.front - k * DEEP; };

  /** Part of a level that is done, 0 to 1. */
  function done(s) { const k = s.layers.findIndex((l) => l.cells.some((v) => v !== NONE)); return s.won || k < 0 ? 1 : Math.max(0, 1 - (s.left + s.layers.length - k) / levelOf(s.level).layers); }

  function shoot(s, d) {
    if (s.over || s.ball || s.wait > 0 || !trace(s, d)) return false;
    s.ball = { d, far: 0, color: s.now };
    s.now = s.next;
    s.next = draw(s);
    return true;
  }
  function swap(s) { if (s.over) return false; [s.now, s.next] = [s.next, s.now]; return true; }

  function tick(s, dt, events) {
    if (s.over) return;
    s.wait = Math.max(0, s.wait - dt);
    if (s.lift > 0) { const d = Math.min(s.lift, dt * 3); s.lift -= d; s.front -= d; } else s.front += pace(s) * dt;
    openFront(s);
    // Behind, new layers follow; empty ones in front are taken away.
    while (s.layers.length > 2 && s.layers[0].cells.every((v) => v === NONE) && s.layers[1].cells.every((v) => v === NONE)) { s.layers.shift(); s.front -= DEEP; }
    while (!allOut(s) && (s.front - (s.layers.length - 1) * DEEP > START - (MANY - 1) * DEEP || s.layers.length < MANY)) { addLayer(s); events.push({ type: 'layer' }); }
    if (s.ball) {
      s.ball.far += SPEED * dt;
      const way = trace(s, s.ball.d);
      if (!way) { if (s.ball.far > 40) s.ball = null; } else if (s.ball.far >= way.far) settle(s, way.spot, events);
    }
    if (allOut(s) && nearest(s) === -99) { s.over = s.won = true; s.ball = null; events.push({ type: 'won' }); return; }
    if (nearest(s) > LIMIT) { s.over = true; events.push({ type: 'over' }); }
  }

  function burst(s, spot, color) {
    s.layers[spot[0]].cells[spot[1]] = color;
    let gone = group(s, spot);
    if (gone.length < 3) gone = [];
    const suns = [];
    for (const c of gone.length ? gone : [spot]) for (const n of around(s, ...c)) if (get(s, n) === SUN) suns.push(n);
    const seen = new Set(gone.map(([k, i]) => k * 100 + i));
    const lit = new Set();
    for (const sun of suns) {
      const id = sun[0] * 100 + sun[1];
      if (lit.has(id)) continue;
      lit.add(id);
      for (const n of [sun, ...around(s, ...sun)]) {
        const v = get(s, n);
        if (v === NONE) continue;
        if (v === SUN) suns.push(n);
        if (!seen.has(n[0] * 100 + n[1])) { seen.add(n[0] * 100 + n[1]); gone.push(n); }
      }
    }
    const popped = gone.map((c) => [...at(s, ...c), get(s, c)]);
    for (const [k, i] of gone) s.layers[k].cells[i] = NONE;
    return { popped, fallen: gone.length ? drop(s) : [], suns: lit.size };
  }
  function settle(s, spot, events) {
    const { color } = s.ball;
    s.ball = null;
    s.wait = WAIT;
    const place = at(s, ...spot);
    const { popped, fallen, suns } = burst(s, spot, color);
    const event = { type: popped.length ? 'burst' : 'stick', at: place, color, popped, fallen, suns };
    if (popped.length) {
      s.chain++;
      s.burst += popped.length + fallen.length;
      event.points = (popped.length * 10 + fallen.length * 20) * Math.min(5, s.chain) * (1 + s.mode);
      event.chain = s.chain;
      s.score += event.points;
      s.lift = Math.min(2, s.lift + fallen.length * 0.05 + (popped.length > 5 ? 0.3 : 0));
    } else s.chain = 0;
    events.push(event);
    const can = colours(s);
    if (can.length) { if (!can.includes(s.now)) s.now = draw(s); if (!can.includes(s.next)) s.next = draw(s); }
  }

  const copy = (s) => ({ ...s, layers: s.layers.map((l) => ({ odd: l.odd, cells: l.cells.slice() })) });
  /** A sensible shot at one of the balls one can reach: { d, swap }. */
  function robot(s) {
    let best = null;
    const tried = new Set();
    s.layers.slice(0, 7).forEach((l, k) => l.cells.forEach((v, i) => {
      if (v === NONE) return;
      const p = at(s, k, i).map((q, j) => q - SHOOTER[j]);
      const long = Math.hypot(...p);
      const d = p.map((q) => q / long);
      const way = trace(s, d);
      if (!way || tried.has(way.spot.join())) return;
      tried.add(way.spot.join());
      for (const change of s.now === s.next ? [false] : [false, true]) {
        const t = copy(s);
        const color = change ? s.next : s.now;
        const { popped, fallen } = burst(t, way.spot, color);
        const value = popped.length ? popped.length * 2 + fallen.length * 3 + Math.max(...popped.map((q) => q[2])) * 1.5 : group(t, way.spot).length * 1.5 - 20 - at(s, ...way.spot)[2] * 0.5;
        if (!best || value > best.value) best = { value, d, swap: change };
      }
    }));
    return best;
  }

  return { COLS, ROWS, DEEP, NONE, SUN, LIMIT, START, SHOOTER, SPEED, MODES, levelOf, newGame, done, sizeOf, at, around, pace, nearest, trace, shoot, swap, tick, robot };
});
