/*
 * Looks ahead in board games for two: iterative deepening, alpha-beta, captures until it is quiet, a table of positions
 * seen before. The game brings its rules as `g`, working on one position p that is changed in place:
 *   copy(p), list(p, captures) -> moves as numbers, make(p, m) -> what unmake(p, m, back) needs, score(p) for the side
 *   to move, gain(p, m) value of what is taken, hash(p), check(p) side to move is in check, illegal(p) after make: the
 *   one who moved left the king in danger. `stuck` is the score of having no move: 0 or a loss.
 * It has no needs of its own, so a page can also run it in a worker from its text.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Thinker = factory(); root.ThinkerText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MATE = 100000;
  const DEEP = 40;

  return function think(g, position, { depth = 6, ms = 1000, noise = 0, slip = 0, calmly = true, past = [], luck = Math.random } = {}) {
    const p = g.copy(position);
    const end = Date.now() + ms;
    const table = new Map();
    const killers = Array.from({ length: DEEP + 2 }, () => [-1, -1]);
    const history = new Map();
    const line = past.slice();
    let nodes = 0;
    let stop = false;

    const sorted = (list, best, ply) => list.map((m) => {
      if (m === best) return [m, 1e9];
      const gain = g.gain(p, m);
      return [m, gain ? 1e7 + gain : killers[ply][0] === m ? 8e6 : killers[ply][1] === m ? 7e6 : history.get(m) || 0];
    }).sort((a, b) => b[1] - a[1]).map((e) => e[0]);

    function calm(alpha, beta, ply) {
      nodes++;
      const still = g.score(p);
      if (still >= beta || ply >= DEEP || !calmly) return still;
      let low = Math.max(alpha, still);
      let best = still;
      for (const m of sorted(g.list(p, true), -1, DEEP)) {
        if (still + g.gain(p, m) + 150 < low) continue; // would not help
        const back = g.make(p, m);
        const score = g.illegal(p) ? null : -calm(-beta, -low, ply + 1);
        g.unmake(p, m, back);
        if (score === null) continue;
        if (score > best) best = score;
        if (score > low) low = score;
        if (low >= beta) break;
      }
      return best;
    }

    function search(left, alpha, beta, ply) {
      if ((++nodes & 511) === 0 && Date.now() > end) stop = true;
      if (stop) return 0;
      const key = g.hash(p);
      if (ply && line.includes(key)) return 0;
      const check = g.check(p);
      const now = left + (check ? 1 : 0);
      if (now <= 0 || ply >= DEEP) return calm(alpha, beta, ply);
      const seen = table.get(key);
      if (seen && ply && seen.left >= now && Math.abs(seen.score) < MATE - 200 && (seen.kind === 0 || (seen.kind > 0 && seen.score >= beta) || (seen.kind < 0 && seen.score <= alpha))) return seen.score;
      let best = -Infinity;
      let bestMove = -1;
      let low = alpha;
      let count = 0;
      line.push(key);
      for (const m of sorted(g.list(p, false), seen ? seen.move : -1, ply)) {
        const quiet = !g.gain(p, m);
        const back = g.make(p, m);
        if (g.illegal(p)) { g.unmake(p, m, back); continue; }
        count++;
        let score;
        if (count === 1) score = -search(now - 1, -beta, -low, ply + 1);
        else {
          const less = quiet && !check && now > 2 && count > 5 ? (count > 14 ? 2 : 1) : 0; // late quiet moves are looked at less deeply first
          score = -search(now - 1 - less, -low - 1, -low, ply + 1);
          if (score > low && (less || score < beta)) score = -search(now - 1, -beta, -low, ply + 1);
        }
        g.unmake(p, m, back);
        if (stop) break;
        if (score > best) { best = score; bestMove = m; }
        if (score > low) low = score;
        if (low >= beta) { if (quiet) { if (killers[ply][0] !== m) killers[ply] = [m, killers[ply][0]]; history.set(m, (history.get(m) || 0) + now * now); } break; }
      }
      line.pop();
      if (stop) return 0;
      if (!count) return check || g.stuck ? ply - MATE : 0;
      table.set(key, { left: now, score: best, move: bestMove, kind: best <= alpha ? -1 : best >= beta ? 1 : 0 });
      return best;
    }

    const root = g.list(p, false).filter((m) => { const back = g.make(p, m); const ok = !g.illegal(p); g.unmake(p, m, back); return ok; });
    if (!root.length) return { move: -1, score: 0, depth: 0 };
    if (luck() < slip) return { move: root[Math.floor(luck() * root.length)], score: 0, depth: 0 };
    const mood = new Map(root.map((m) => [m, noise ? (luck() - 0.5) * 2 * noise : 0]));
    let order = root.map((m) => [m, g.gain(p, m)]).sort((a, b) => b[1] - a[1]).map((e) => e[0]);
    let result = { move: order[0], score: 0, depth: 0 };
    const start = g.hash(p);
    for (let d = 1; d <= depth && !stop; d++) {
      const scores = [];
      let low = -Infinity;
      line.push(start);
      for (const m of order) {
        const back = g.make(p, m);
        // With moods every move needs its exact score.
        const score = -search(d - 1, -Infinity, noise ? Infinity : -low, 1) + mood.get(m);
        g.unmake(p, m, back);
        if (stop) break;
        scores.push([m, score]);
        if (score > low) low = score;
      }
      line.pop();
      if (scores.length && (!stop || scores[0][0] === order[0])) { // also a part of a round is worth something: the best of last time came first
        const best = scores.reduce((a, b) => (b[1] > a[1] ? b : a));
        if (!stop || best[1] > scores[0][1] || scores.length === 1) result = { move: best[0], score: best[1], depth: d };
      }
      if (stop) break;
      const rank = new Map(scores.map(([m, s]) => [m, s]));
      order = order.slice().sort((a, b) => (b === result.move) - (a === result.move) || rank.get(b) - rank.get(a));
      if (Math.abs(result.score) > MATE - 200) break;
    }
    return result;
  };
});
