/*
 * Checkers on 8 by 8, and a computer that plays it. No drawing in here.
 * A position is a list of 64, row by row from the top: 0 free, 1 a stone and 2 a king of the one who begins at the
 * bottom, -1 and -2 of the other. A move is { path, taken }: the places it goes to, the first one is where it stands.
 * With `far` rules kings go as far as they like, stones take backwards too and the most has to be taken.
 * The factory has no needs of its own, so the page can also run it in a worker from its text.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WIN = 100000;
  const QUIET = 50; // so many half moves with kings only and nothing taken are a draw
  const RIVALS = [
    { name: 'Snail', depth: 1, slip: 0.55 }, // `slip`: how often it doesn't look
    { name: 'Duck', depth: 2, slip: 0.22 },
    { name: 'Frog', depth: 4, slip: 0.08 },
    { name: 'Cat', depth: 6, slip: 0 },
    { name: 'Owl', depth: 40, slip: 0, ms: 1100 },
  ];
  // Slanting ways from every place: up left, up right, down left, down right.
  const RAYS = Array.from({ length: 64 }, (_, p) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]) => {
    const line = [];
    for (let x = (p % 8) + dx, y = (p >> 3) + dy; x >= 0 && y >= 0 && x < 8 && y < 8; x += dx, y += dy) line.push(y * 8 + x);
    return line;
  }));
  const last = (who) => (who > 0 ? 0 : 7); // the row where a stone becomes a king
  const ways = (who) => (who > 0 ? [0, 1] : [2, 3]);

  const start = () => Array.from({ length: 64 }, (_, p) => ((p + (p >> 3)) % 2 ? (p < 24 ? -1 : p > 39 ? 1 : 0) : 0));

  function takes(b, p, who, far, list) {
    const piece = b[p];
    const king = Math.abs(piece) === 2;
    const dirs = king || far ? [0, 1, 2, 3] : ways(who);
    b[p] = 0;
    const go = (at, path, taken) => {
      let more = false;
      for (const d of dirs) {
        const line = RAYS[at][d];
        let i = 0;
        if (king && far) while (i < line.length && !b[line[i]]) i++;
        const victim = line[i];
        if (i + 1 >= line.length || Math.sign(b[victim]) !== -who || taken.includes(victim) || b[line[i + 1]]) continue;
        for (let k = i + 1; k < line.length && !b[line[k]]; k++) {
          more = true;
          const to = line[k];
          if (!king && !far && to >> 3 === last(who)) list.push({ path: path.concat(to), taken: taken.concat(victim) }); // becomes a king and rests
          else go(to, path.concat(to), taken.concat(victim));
          if (!(king && far)) break;
        }
      }
      if (!more && taken.length) list.push({ path, taken });
    };
    go(p, [p], []);
    b[p] = piece;
  }

  /** All moves; whoever can take has to. */
  function moves(b, who, far) {
    const list = [];
    for (let p = 0; p < 64; p++) if (Math.sign(b[p]) === who) takes(b, p, who, far, list);
    if (list.length) {
      if (!far) return list;
      const most = Math.max(...list.map((m) => m.taken.length));
      return list.filter((m) => m.taken.length === most);
    }
    for (let p = 0; p < 64; p++) {
      if (Math.sign(b[p]) !== who) continue;
      const king = Math.abs(b[p]) === 2;
      for (const d of king ? [0, 1, 2, 3] : ways(who)) for (const to of RAYS[p][d]) { if (b[to]) break; list.push({ path: [p, to], taken: [] }); if (!king || !far) break; }
    }
    return list;
  }

  function play(b, { path, taken }) {
    const next = b.slice();
    const to = path[path.length - 1];
    const piece = next[path[0]];
    next[path[0]] = 0;
    for (const p of taken) next[p] = 0;
    next[to] = Math.abs(piece) === 1 && to >> 3 === last(piece) ? piece * 2 : piece;
    return next;
  }

  /** Plays a list of paths from the start: { board, turn, end } with `end` '', 'won' (by the one before) or 'draw'. */
  function replay(paths, far) {
    let board = start();
    let turn = 1;
    let quiet = 0;
    const seen = new Map();
    let end = '';
    for (const path of paths) {
      const move = moves(board, turn, far).find((m) => m.path.join() === path.join());
      quiet = move.taken.length || Math.abs(board[path[0]]) === 1 ? 0 : quiet + 1;
      board = play(board, move);
      turn = -turn;
      const key = `${board.join('')}${turn}`;
      seen.set(key, (seen.get(key) || 0) + 1);
      if (!moves(board, turn, far).length) end = 'won'; else if (quiet >= QUIET || seen.get(key) >= 3) end = 'draw';
    }
    return { board, turn, end };
  }

  /** How good it looks for `who`. */
  function evaluate(b, who, far) {
    let sum = 0;
    let mine = 0;
    let other = 0;
    for (let p = 0; p < 64; p++) {
      const d = b[p];
      if (!d) continue;
      const side = d > 0 ? 1 : -1;
      const x = p % 8;
      const ahead = side > 0 ? 7 - (p >> 3) : p >> 3;
      let worth = d === side ? 100 + ahead * ahead * 0.7 + (ahead === 0 ? 9 : 0) : far ? 330 : 165;
      if (x > 1 && x < 6) worth += 4;
      sum += side * worth;
      if (side === who) mine++; else other++;
    }
    // Whoever is ahead likes to swap.
    return sum * who + ((mine - other) * 60) / (mine + other);
  }

  /** The best move for `turn`: { move, value, depth }. */
  function think(b, turn, { depth = 6, ms = 700, slip = 0, far = false, random = Math.random } = {}) {
    const free = moves(b, turn, far);
    if (free.length === 1 || (slip && random() < slip)) return { move: free[Math.floor(random() * free.length)], value: 0, depth: 0 };
    const until = Date.now() + ms;
    const STOP = {};
    let nodes = 0;
    function search(board, who, left, low, high, ply) {
      if (!(++nodes & 127) && Date.now() > until) throw STOP;
      const list = moves(board, who, far);
      if (!list.length) return -WIN + ply;
      if (left <= 0 && !list[0].taken.length) return evaluate(board, who, far); // exchanges are played to their end
      let best = -Infinity;
      for (const m of list) {
        const value = -search(play(board, m), -who, left - 1, -high, -low, ply + 1);
        if (value > best) best = value;
        if (best > low) low = best;
        if (low >= high) break;
      }
      return best;
    }
    let result = { move: free[0], value: 0, depth: 0 };
    let order = free.map((m) => [random(), m]).sort((x, y) => x[0] - y[0]).map((e) => e[1]);
    for (let d = 1; d <= depth; d++) {
      try {
        const list = [];
        let top = -Infinity;
        for (const m of order) {
          const value = -search(play(b, m), -turn, d - 1, -Infinity, -top, 1);
          list.push([value, m]);
          if (value > top) top = value;
        }
        list.sort((x, y) => y[0] - x[0]);
        result = { move: list[0][1], value: top, depth: d };
        order = list.map((e) => e[1]);
        if (Math.abs(top) > WIN - 100) break;
      } catch (e) {
        if (e !== STOP) throw e;
        break;
      }
    }
    return result;
  }

  return { RIVALS, WIN, start, moves, play, replay, evaluate, think };
});
