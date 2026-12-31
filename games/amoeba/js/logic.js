/*
 * Rules of Amoeba, and how the computer thinks. The paper has W x H squares; a position is a list of W * H numbers, 1 for
 * X, -1 for O, 0 for empty. X begins. Whoever gets five or more in a line wins. All that counts for thinking are the
 * "rows": every five squares in a line that somebody could still fill alone.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 12;
  const H = 16;
  const RIVALS = [
    { name: 'Snail', depth: 0, slip: 0.5, blind: 0.35, ms: 100 }, { name: 'Duck', depth: 0, slip: 0.22, blind: 0.08, ms: 100 }, { name: 'Frog', depth: 2, slip: 0.1, blind: 0, ms: 400 },
    { name: 'Cat', depth: 3, slip: 0.03, blind: 0, ms: 800 }, { name: 'Owl', depth: 12, slip: 0, blind: 0, ms: 1500, fours: true },
  ];
  const WAYS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  const ROWS = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [dx, dy] of WAYS) {
    const [u, v] = [x + dx * 4, y + dy * 4];
    if (u < W && v >= 0 && v < H) ROWS.push([0, 1, 2, 3, 4].map((k) => (y + dy * k) * W + x + dx * k));
  }
  const IN = Array.from({ length: W * H }, () => []);
  ROWS.forEach((r, i) => { for (const c of r) IN[c].push(i); });
  const NEAR = Array.from({ length: W * H }, (_, c) => { const [x, y] = [c % W, Math.floor(c / W)]; const out = []; for (let dy = -2; dy < 3; dy++) for (let dx = -2; dx < 3; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H && (Math.abs(dx) !== 1 || Math.abs(dy) !== 2) && (Math.abs(dy) !== 1 || Math.abs(dx) !== 2)) out.push(c + dy * W + dx); return out; });

  const start = () => new Array(W * H).fill(0);
  /** The squares of the line that contains `c`, when it has five or more; else null. */
  function line(b, c) {
    const who = b[c];
    if (!who) return null;
    const [x, y] = [c % W, Math.floor(c / W)];
    for (const [dx, dy] of WAYS) {
      const list = [c];
      for (const s of [1, -1]) for (let k = s; ; k += s) { const [u, v] = [x + dx * k, y + dy * k]; if (u < 0 || v < 0 || u >= W || v >= H || b[v * W + u] !== who) break; if (s > 0) list.push(v * W + u); else list.unshift(v * W + u); }
      if (list.length > 4) return list;
    }
    return null;
  }

  /* ---------- Thinking ---------- */

  const WORTH = [0, 1, 11, 75, 420, 1e6];
  const ATTACK = [1, 9, 62, 520, 1e6];
  const DEFEND = [1, 7, 48, 400, 1e5];
  const WIN = 1e7;

  function board(cells) {
    const b = cells.slice();
    const own = [new Uint8Array(ROWS.length), new Uint8Array(ROWS.length)]; // how many of X and of O are in each row
    const s = { b, own, sum: 0 };
    s.put = (c, who) => {
      const [m, o] = who > 0 ? own : [own[1], own[0]];
      for (const r of IN[c]) { if (!o[r]) s.sum += who * (WORTH[m[r] + 1] - WORTH[m[r]]); else if (!m[r]) s.sum += who * WORTH[o[r]]; m[r]++; }
      b[c] = who;
    };
    s.back = (c) => {
      const who = b[c];
      const [m, o] = who > 0 ? own : [own[1], own[0]];
      for (const r of IN[c]) { m[r]--; if (!o[r]) s.sum -= who * (WORTH[m[r] + 1] - WORTH[m[r]]); else if (!m[r]) s.sum -= who * WORTH[o[r]]; }
      b[c] = 0;
    };
    b.forEach((who, c) => { if (who) { b[c] = 0; s.put(c, who); } });
    return s;
  }
  const sideOf = (s, who) => (who > 0 ? s.own : [s.own[1], s.own[0]]);
  /** Squares where `who` gets five at once. */
  function fives(s, who) {
    const [m, o] = sideOf(s, who);
    const out = [];
    for (let r = 0; r < ROWS.length; r++) if (m[r] === 4 && !o[r]) { const c = ROWS[r].find((q) => !s.b[q]); if (!out.includes(c)) out.push(c); }
    return out;
  }
  function value(s, c, who) { const [m, o] = sideOf(s, who); let v = 0; for (const r of IN[c]) { if (!o[r]) v += ATTACK[m[r]]; if (!m[r]) v += DEFEND[o[r]]; } return v; }
  /** Good squares, best first: [[c, value]]. */
  function ideas(s, who, most) {
    const seen = new Uint8Array(W * H);
    const out = [];
    for (let c = 0; c < W * H; c++) if (s.b[c]) for (const n of NEAR[c]) if (!s.b[n] && !seen[n]) { seen[n] = 1; out.push([n, value(s, n, who)]); }
    if (!out.length) for (let c = 0; c < W * H; c++) if (!s.b[c]) out.push([c, value(s, c, who)]);
    out.sort((p, q) => q[1] - p[1]);
    return out.slice(0, most);
  }
  /** A win by nothing but fours, each of which has to be answered: the first square, or -1. */
  function chain(s, who, left, budget) {
    const now = fives(s, who);
    if (now.length) return now[0];
    if (left < 1 || budget.n-- < 0) return -1;
    const must = fives(s, -who);
    if (must.length > 1) return -1;
    const [m, o] = sideOf(s, who);
    const tried = new Set();
    for (let r = 0; r < ROWS.length; r++) {
      if (m[r] !== 3 || o[r]) continue;
      for (const c of ROWS[r]) {
        if (s.b[c] || tried.has(c) || (must.length && must[0] !== c)) continue;
        tried.add(c);
        s.put(c, who);
        const wins = fives(s, who);
        let good = wins.length > 1 && !fives(s, -who).length;
        if (!good && wins.length === 1 && !fives(s, -who).some((q) => q !== wins[0])) { s.put(wins[0], -who); good = !line(s.b, wins[0]) && chain(s, who, left - 1, budget) >= 0; s.back(wins[0]); }
        s.back(c);
        if (good) return c;
      }
    }
    return -1;
  }

  /** options: depth, ms, slip (how often it plays something else), blind (how often it misses a four), fours, luck. */
  function think(cells, turn, { depth = 4, ms = 800, slip = 0, blind = 0, fours = false, luck = Math.random } = {}) {
    const s = board(cells);
    if (cells.every((v) => !v)) return { move: (H / 2 - (luck() < 0.5 ? 0 : 1)) * W + W / 2 - (luck() < 0.5 ? 0 : 1), score: 0 };
    const mine = fives(s, turn);
    if (mine.length && luck() >= blind / 2) return { move: mine[0], score: WIN };
    const must = fives(s, -turn);
    if (must.length && luck() >= blind) return { move: must[0], score: 0 };
    const list = ideas(s, turn, 14);
    if (luck() < slip) { const some = list.slice(1, 9); if (some.length) return { move: some[Math.floor(luck() * some.length)][0], score: 0 }; }
    if (fours) { const c = chain(s, turn, 9, { n: 6000 }); if (c >= 0) return { move: c, score: WIN - 50 }; }
    if (!depth) { const good = list.filter(([, v]) => v >= list[0][1] * 0.92); return { move: good[Math.floor(luck() * good.length)][0], score: 0 }; }

    const until = Date.now() + ms;
    let nodes = 0;
    const late = () => (++nodes & 255) === 0 && Date.now() > until;
    const STOP = {};
    function search(who, left, low, high, ply) {
      if (late()) throw STOP;
      if (fives(s, who).length) return WIN - ply;
      const forced = fives(s, -who);
      if (forced.length > 1) return -(WIN - ply - 1);
      if (left <= 0 && !forced.length) {
        // Whoever is to move is better than it looks: a three of his becomes a four now.
        const [m, o] = sideOf(s, who);
        let tempo = 25;
        for (let r = 0; r < ROWS.length; r++) if (m[r] === 3 && !o[r]) { tempo = 160; break; }
        return s.sum * who + tempo;
      }
      const moves = forced.length ? forced : ideas(s, who, left > 3 ? 9 : 7).map((e) => e[0]);
      let best = -Infinity;
      for (const c of moves) {
        s.put(c, who);
        let v;
        try { v = -search(-who, forced.length && ply < 14 ? left : left - 1, -high, -low, ply + 1); } finally { s.back(c); }
        if (v > best) best = v;
        if (v > low) low = v;
        if (low >= high) break;
      }
      return best;
    }
    let best = { move: list[0][0], score: 0, depth: 0 };
    let order = list.map((e) => e[0]);
    if (fours) {
      // Nothing that lets the other one win by fours alone, if there is anything else.
      const safe = order.filter((c) => { s.put(c, turn); const bad = chain(s, -turn, 7, { n: 700 }) >= 0; s.back(c); return !bad; });
      if (safe.length) order = safe;
      best.move = order[0];
    }
    for (let d = 1; d <= depth; d++) {
      const found = [];
      let low = -Infinity;
      try {
        for (const c of order) { s.put(c, turn); let v; try { v = -search(-turn, d - 1, -Infinity, -low, 1); } finally { s.back(c); } found.push([c, v]); if (v > low) low = v; }
      } catch (e) { if (e !== STOP) throw e; break; }
      found.sort((p, q) => q[1] - p[1]);
      order = found.map((e) => e[0]);
      best = { move: found[0][0], score: found[0][1], depth: d };
      if (Math.abs(best.score) > WIN / 2) break;
    }
    return best;
  }
  return { W, H, RIVALS, ROWS, start, line, board, fives, chain, think };
});
