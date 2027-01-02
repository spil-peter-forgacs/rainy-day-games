/*
 * The rules of Rails Ahead: lay the track from a hand of three pieces while the train is already coming.
 *
 * A piece is a set of openings, one bit per side: 1 up, 2 right, 4 down, 8 left; 15 is a crossing, on which the
 * train goes straight on. Directions are 0 up, 1 right, 2 down, 3 left. Cells are numbered row by row.
 */
(function (root) {
  'use strict';

  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const PIECES = [5, 10, 3, 6, 12, 9, 15];
  const HAND = 3;
  const back = (d) => (d + 2) % 4;
  const bit = (d) => 1 << d;

  /** Where a train heading in `d` leaves a piece, or -1 when the piece is closed on this side. */
  function through(piece, d) {
    if (!piece || !(piece & bit(back(d)))) return -1;
    if (piece === 15) return d;
    for (let out = 0; out < 4; out++) if (out !== back(d) && piece & bit(out)) return out;
    return -1;
  }
  /** The cell after `at` in direction `d`: { at, d }, through a mole tunnel if there is one, or null. */
  function ahead(level, at, d) {
    for (let n = 0; n < 3; n++) {
      const x = at % level.w + DIRS[d][0];
      const y = Math.floor(at / level.w) + DIRS[d][1];
      if (x < 0 || y < 0 || x >= level.w || y >= level.h) return null;
      at = y * level.w + x;
      const other = level.holes.indexOf(at);
      if (other < 0) return level.rocks.includes(at) ? null : { at, d };
      at = level.holes[1 - other];
    }
    return null;
  }

  /* ---------- A game ---------- */

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [list[i], list[k]] = [list[k], list[i]]; }
    return list;
  }
  /** Piece number `n` of a level, the same for everybody. Each bag of 13 has all kinds. */
  function piece(level, n) {
    const bag = Math.floor(n / 13);
    return shuffle([5, 5, 5, 10, 10, 10, 3, 6, 12, 9, 15, ...shuffle([3, 6, 12, 9], rng(level.seed * 7 + bag)).slice(0, 2)], rng(level.seed * 131 + bag))[n % 13];
  }

  const begin = (level) => ({
    laid: { ...level.laid }, hand: Array.from({ length: HAND }, (_, i) => piece(level, i)), used: 0,
    time: -level.wait, going: false, way: [{ at: level.start.at, d: level.start.d, out: through(level.laid[level.start.at], level.start.d) }], // the cells of the train, the last one is where its front is
    got: [], over: '', fast: false,
  });

  /** The train is on this cell, or has gone over it: nothing can be changed here. */
  const fixed = (level, s, at) => level.rocks.includes(at) || level.holes.includes(at) || level.laid[at] !== undefined || (s.time > 0 && s.way.some((w) => w.at === at));
  function lay(level, s, slot, at) {
    if (s.over || fixed(level, s, at) || s.laid[at] === s.hand[slot]) return false;
    s.laid[at] = s.hand[slot];
    take(level, s, slot);
    return true;
  }
  /** Takes the piece out of the hand. A new one comes. */
  function take(level, s, slot) {
    s.used++;
    s.going = true;
    s.hand[slot] = piece(level, HAND - 1 + s.used);
  }
  function drop(level, s, slot) { if (s.over) return false; take(level, s, slot); return true; }

  /** Lets `dt` seconds pass. Returns what happened: 'start', 'stop' (a passenger), 'won', 'lost'. */
  function pass(level, s, dt) {
    const events = [];
    if (!s.going || s.over) return events;
    const was = s.time;
    s.time += s.fast ? dt * 5 : dt;
    if (was <= 0 && s.time > 0) { events.push({ type: 'start' }); enter(level, s, events); }
    // The train is in the cell way[n] from time n to time n + 1, counted in cells.
    while (!s.over && s.time / level.pace >= s.way.length) {
      const last = s.way[s.way.length - 1];
      if (last.at === level.end.at && last.out === level.end.d) {
        if (s.got.length === level.stops.length) { s.over = 'won'; events.push({ type: 'won' }); break; }
        s.over = 'lost'; events.push({ type: 'lost', why: 'left' }); break;
      }
      const next = ahead(level, last.at, last.out);
      if (!next) { s.over = 'lost'; events.push({ type: 'lost', why: 'wall' }); break; }
      s.way.push({ at: next.at, d: next.d, out: -1 });
      enter(level, s, events);
    }
    return events;
  }
  function enter(level, s, events) {
    const here = s.way[s.way.length - 1];
    here.out = through(s.laid[here.at], here.d);
    if (here.out < 0) { s.over = 'lost'; events.push({ type: 'lost', why: s.laid[here.at] ? 'closed' : 'gap', at: here.at }); return; }
    const stop = level.stops.indexOf(here.at);
    if (stop >= 0 && !s.got.includes(stop)) { s.got.push(stop); events.push({ type: 'stop', stop }); }
  }
  /** Is the track complete from the train to the end, with everybody picked up? */
  function ready(level, s) {
    const got = new Set(s.got);
    let { at, d } = s.way[s.way.length - 1];
    for (let n = 0; n < 200; n++) {
      const out = through(s.laid[at], d);
      if (out < 0) return false;
      if (level.stops.includes(at)) got.add(level.stops.indexOf(at));
      if (at === level.end.at && out === level.end.d) return got.size === level.stops.length;
      const next = ahead(level, at, out);
      if (!next) return false;
      ({ at, d } = next);
    }
    return false;
  }

  /* ---------- The stationmaster, who can plan ---------- */

  const between = (d, out) => bit(back(d)) | bit(out);
  const ORDERS = [[[]], [[0]], [[0, 1], [1, 0]], [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]];
  ORDERS[4] = ORDERS[3].flatMap((o) => [0, 1, 2, 3].map((i) => o.slice(0, i).concat([3], o.slice(i))));

  /** The cheapest way for the train from here on: a list of { at, piece } that are still to be laid, in the order they are needed. */
  function plan(level, s, far = 1.5) {
    const first = s.way[s.way.length - 1];
    const left = level.stops.map((at, i) => i).filter((i) => !s.got.includes(i));
    const cells = level.w * level.h;
    const sure = (at) => fixed(level, s, at);
    let best = null;
    const leg = (from, goal, used, last) => {
      const cost = new Map([[from.at * 4 + from.d, 0]]);
      const came = new Map();
      const open = [[0, from.at, from.d]];
      const shut = new Set();
      while (open.length) {
        let k = 0;
        for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i;
        const [c, at, d] = open.splice(k, 1)[0];
        const key = at * 4 + d;
        if (shut.has(key)) continue;
        shut.add(key);
        if (at === goal && !last) return { c, at, d, came };
        const old = s.laid[at];
        const firm = old !== undefined && (sure(at) || used.has(at));
        for (let out = 0; out < 4; out++) {
          if (out === back(d)) continue;
          const want = between(d, out);
          let price;
          let need = want;
          if (used.has(at)) { if (used.get(at) !== 15 || out !== d) continue; price = 0; need = 15; }
          else if (old !== undefined && through(old, d) === out) { price = 0.01; need = old; }
          else if (firm) continue;
          else if (s.hand.includes(want)) price = 1;
          else if (out === d && s.hand.includes(15)) { price = 1.02; need = 15; }
          else price = far;
          if (at === goal) { if (out === level.end.d) return { c: c + price, at, d, came, end: need }; continue; }
          const next = ahead(level, at, out);
          if (!next) continue;
          const nk = next.at * 4 + next.d;
          const nc = c + price;
          if (nc < (cost.has(nk) ? cost.get(nk) : 1e9)) { cost.set(nk, nc); came.set(nk, [key, need]); open.push([nc, next.at, next.d]); }
        }
      }
      return null;
    };
    for (const order of ORDERS[left.length]) {
      const used = new Map();
      const list = [];
      let here = { at: first.at, d: first.d };
      let total = 0;
      let fine = true;
      for (let i = 0; i <= order.length; i++) {
        const last = i === order.length;
        const r = leg(here, last ? level.end.at : level.stops[left[order[i]]], used, last);
        if (!r) { fine = false; break; }
        total += r.c;
        const part = [];
        for (let key = r.at * 4 + r.d; r.came.has(key);) { const [before, need] = r.came.get(key); part.unshift({ at: before >> 2, piece: need }); key = before; if (part.length > cells * 2) return null; }
        if (last) part.push({ at: r.at, piece: r.end });
        // A cell twice in one leg would need a crossing: that is for clever people, not for the stationmaster.
        for (const p of part) { if (used.has(p.at) && used.get(p.at) !== 15) { fine = false; } if (part.filter((q) => q.at === p.at).length > 1 && p.piece !== 15) fine = false; used.set(p.at, p.piece); list.push(p); }
        if (!fine) break;
        here = { at: r.at, d: r.d };
      }
      if (fine && (!best || total < best.total)) best = { total, list: list.filter((p) => s.laid[p.at] !== p.piece) };
    }
    return best;
  }
  /** What to do next: { slot, at } to lay a piece, { slot } to put one away, or null when all is done. */
  function advise(level, s, far) {
    const way = plan(level, s, far);
    if (!way || !way.list.length) return null;
    for (const p of way.list) { const slot = s.hand.indexOf(p.piece); if (slot >= 0) return { slot, at: p.at }; }
    const need = way.list.map((p) => p.piece);
    const slots = s.hand.map((p, i) => i).sort((a, b) => need.filter((n) => n === s.hand[a]).length - need.filter((n) => n === s.hand[b]).length || (s.hand[a] === 15) - (s.hand[b] === 15));
    return { slot: slots[0] };
  }
  /** Plays a level, one piece every `beat` seconds. */
  function robot(level, { beat = 1.7, far = 1.5 } = {}) {
    const s = begin(level);
    let spare = 1e9; // the least time the track was ahead of the train
    for (let n = 0; n < 90 && !s.over; n++) {
      const move = advise(level, s, far);
      if (!move) { if (!ready(level, s)) return { won: false, used: s.used }; break; }
      if (move.at === undefined) drop(level, s, move.slot); else lay(level, s, move.slot, move.at);
      pass(level, s, beat);
    }
    if (ready(level, s)) spare = (s.way.length + 0) * level.pace - s.time;
    while (!s.over) pass(level, s, 1);
    return { won: s.over === 'won', used: s.used, spare };
  }

  /* ---------- Levels ---------- */

  function make(number, seed) {
    const random = rng(seed);
    const int = (n) => Math.floor(random() * n);
    const hard = Math.min(1, (number - 1) / 45);
    const w = number < 4 ? 5 : 6;
    const h = number < 3 ? 5 : number < 8 ? 6 : 7;
    const cells = shuffle(Array.from({ length: w * h }, (_, i) => i), random);
    // The train comes out of a tunnel at one side and goes into one at another.
    const gate = (side) => { const x = side === 0 || side === 2 ? 1 + int(w - 2) : side === 1 ? w - 1 : 0; const y = side === 1 || side === 3 ? 1 + int(h - 2) : side === 2 ? h - 1 : 0; return { at: y * w + x, side }; };
    const a = gate(number < 6 ? 3 : int(4));
    const b = gate(number < 6 ? 1 : (a.side + 1 + int(3)) % 4);
    const start = { at: a.at, d: back(a.side) };
    const end = { at: b.at, d: b.side };
    if (start.at === end.at) return null;
    const busy = new Set([start.at, end.at]);
    const free = (edge) => { for (;;) { const at = cells.pop(); if (at === undefined) return null; const x = at % w; const y = Math.floor(at / w); if (!busy.has(at) && (!edge || (x && y && x < w - 1 && y < h - 1))) { busy.add(at); return at; } } };
    const stops = Array.from({ length: number === 1 ? 0 : number < 5 ? 1 : number < 14 ? 1 + int(2) : number < 30 ? 2 + int(2) : 2 + int(3) }, () => free());
    const rocks = Array.from({ length: number < 3 ? 0 : Math.min(8, 1 + int(3) + Math.floor(hard * 4)) }, () => free());
    const holes = number >= 9 && (number === 9 || random() < 0.35) ? [free(true), free(true)] : [];
    if ([...stops, ...rocks, ...holes].includes(null)) return null;
    const laid = { [start.at]: start.d % 2 ? 10 : 5 };
    const level = { level: number, seed, w, h, start, end, stops, rocks, holes, laid, wait: Math.round(14 - hard * 4), pace: +(5.2 - hard * 2.4).toFixed(2) };
    // Old track that still lies there.
    if (number >= 6 && (number === 6 || random() < 0.45)) for (let n = 1 + int(3); n > 0; n--) { const at = free(); if (at !== null) laid[at] = PIECES[int(6 + (random() < 0.3))]; }
    return level;
  }
  const cache = new Map();
  function createLevel(number) {
    if (cache.has(number)) return cache.get(number);
    for (let seed = number * 7919; ; seed++) {
      const level = make(number, seed);
      if (!level) continue;
      const way = plan(level, begin(level));
      if (!way || way.list.length < Math.min(13, 4 + number * 0.5) || way.list.length > 24) continue;
      const runs = [1.1, 1.3, 1.5, 1.8, 2.2].map((far) => robot(level, { far })).filter((r) => r.won);
      level.target = Math.min(...runs.map((r) => r.used));
      // Time to think: a slow stationmaster has to manage it, too, and the pieces should not come too unlucky.
      if (runs.length < 3 || level.target > way.list.length + (number < 8 ? 3 : 7) || !robot(level, { beat: number < 12 ? 4 : number < 28 ? 3 : 2.3 }).won) continue;
      cache.set(number, level);
      return level;
    }
  }

  const api = { DIRS, PIECES, HAND, back, through, ahead, piece, begin, fixed, lay, drop, pass, ready, plan, advise, robot, createLevel, rng };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
